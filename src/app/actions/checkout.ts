'use server';

import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CATALOGUE_TAG } from '@/lib/catalogue-cache';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { resolveCart, computeTotals } from '@/lib/cart';
import { checkoutSchema } from '@/lib/validation';
import { generateOrderNumber } from '@/lib/utils';
import { primaryImage } from '@/lib/serialize';
import { isRazorpayConfigured } from '@/lib/payments';
import { notifyOrderPlaced } from '@/lib/mail';
import { log } from '@/lib/log';
import { grantOrderAccess } from '@/lib/order-access';
import { SoldOutError, isSoldOutError } from '@/lib/errors';
import { isSameAddress, MAX_SAVED_ADDRESSES } from '@/lib/address-match';
import { Prisma } from '@prisma/client';
import { storedQuantitySchema } from '@/lib/schemas/cart';
import { limitByIp, limitByPrivateKey, RATE_LIMITED_MESSAGE } from '@/lib/rate-limit';
import { codAllowed, codMaxTotal, parseIdempotencyKey } from '@/lib/checkout-rules';
import { codMaxOpenOrdersPerContact } from '@/content/policy';
import { formatPrice } from '@/lib/utils';

// CheckoutState and initialCheckoutState live in lib/form-state.ts — see the
// note there on why a 'use server' module cannot export them.
import type { CheckoutState } from '@/lib/form-state';

/**
 * Places an order.
 *
 * The important property here is that prices and stock are read from the
 * database inside the transaction — never from the client. A cart posted with
 * tampered prices, or containing a piece that sold thirty seconds ago, is
 * rejected rather than honoured.
 */
export async function placeOrder(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  // Placing an order takes a piece off sale before anybody has paid for it, so
  // this is the most valuable thing on the site to abuse. Limited by address
  // first (cheap, before any parsing) and by email once we have one.
  if (!(await limitByIp('checkout')).ok) {
    log.warn('checkout.rate_limited', { by: 'ip' });
    return { status: 'error', message: RATE_LIMITED_MESSAGE };
  }

  const raw = Object.fromEntries(formData);
  const parsed = checkoutSchema.safeParse({
    ...raw,
    saveAddress: raw.saveAddress === 'on' || raw.saveAddress === 'true',
  });

  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === 'string' && !errors[key]) errors[key] = issue.message;
    }
    return { status: 'error', message: 'Please check the highlighted fields.', errors };
  }

  const input = parsed.data;

  if (!(await limitByPrivateKey('checkoutEmail', input.email)).ok) {
    return { status: 'error', message: RATE_LIMITED_MESSAGE };
  }

  // A replayed submission — a double click, a retried POST — carries the token
  // the first one did. If an order already exists for it, that order is the
  // answer: send the buyer to it rather than failing on a bag the first
  // submission already emptied, or worse, creating a second order.
  const key = parseIdempotencyKey(raw.idempotencyKey);

  /**
   * If an order already exists for this submission's token, go to it. Called
   * first, and again before every answer that could be wrong *because* the
   * first submission won: a double click's second request can find the bag
   * already emptied, or the piece already taken, and "your bag is empty" is the
   * wrong thing to tell a buyer whose order was just placed.
   */
  const replay = async (): Promise<void> => {
    if (!key) return;
    const existing = await prisma.order.findUnique({ where: { idempotencyKey: key }, select: { number: true } });
    if (!existing) return;
    log.info('checkout.replayed', { order: existing.number });
    await grantOrderAccess(existing.number);
    redirect(`/checkout/confirmation/${existing.number}`);
  };
  await replay();

  if (input.paymentMethod === 'RAZORPAY' && !isRazorpayConfigured()) {
    return {
      status: 'error',
      message: 'Online payment is not available right now. Please choose cash on delivery.',
    };
  }

  const session = await auth();
  const cart = await resolveCart();
  if (!cart) {
    await replay();
    return { status: 'error', message: 'Your bag is empty.' };
  }

  const items = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          price: true,
          images: true,
          stock: true,
          status: true,
        },
      },
    },
  });

  if (items.length === 0) {
    await replay();
    return { status: 'error', message: 'Your bag is empty.' };
  }

  // The cart is data in a table, not a promise. A row written before quantity
  // was validated — or by hand — could hold zero, a negative or a figure no bag
  // should carry; nothing downstream may be allowed to do arithmetic on it.
  if (
    items.some(
      (i) =>
        !storedQuantitySchema.safeParse(i.quantity).success ||
        !Number.isInteger(i.product.price) ||
        i.product.price <= 0,
    )
  ) {
    return {
      status: 'error',
      message: 'Something in your bag is not valid. Please remove it and add it again.',
    };
  }

  const unavailable = items.filter(
    (i) => i.product.status !== 'ACTIVE' || i.product.stock < i.quantity,
  );
  if (unavailable.length > 0) {
    await replay();
    return {
      status: 'error',
      message: `${unavailable
        .map((i) => i.product.name)
        .join(', ')} sold before this order was placed. Please remove it from your bag.`,
    };
  }

  // Authoritative pricing, computed server-side from current catalogue rows.
  const lines = items.map((i) => ({
    productId: i.product.id,
    name: i.product.name,
    slug: i.product.slug,
    image: primaryImage(i.product.images),
    price: i.product.price,
    quantity: i.quantity,
    stock: i.product.stock,
    categorySlug: '',
    id: i.id,
  }));
  const totals = computeTotals(lines);

  if (!Number.isInteger(totals.total) || totals.total <= 0) {
    log.error('checkout.unpriceable_cart', { total: totals.total });
    return { status: 'error', message: 'Your bag could not be priced. Please review it.' };
  }

  // The store may cap cash on delivery. Enforced here, not only by hiding the
  // option: the form is a suggestion, this is the rule.
  if (input.paymentMethod === 'COD' && !codAllowed(totals.total)) {
    const limit = codMaxTotal();
    return {
      status: 'error',
      message: `Cash on delivery is available for orders up to ${formatPrice(limit ?? 0)}. ${
        isRazorpayConfigured()
          ? 'Please choose online payment for this order.'
          : 'Please write to us and we will arrange payment with you.'
      }`,
    };
  }

  // Cash on delivery confirms at once and takes a one-of-one piece off sale
  // with no money moved, so one contact may hold only a few open COD orders at
  // a time. A real buyer meets this almost never; a run of fake orders under
  // one email does at once. Checked before placement and re-checked
  // against a replay first, so a double-submitted order is never refused.
  if (input.paymentMethod === 'COD') {
    const open = await prisma.order.count({
      where: {
        paymentMethod: 'COD',
        status: { in: ['CONFIRMED', 'IN_PRODUCTION', 'PACKED', 'SHIPPED'] },
        // Email only: a phone is often shared by a household, and refusing a
        // second family member's order is worse than the abuse it would stop.
        email: input.email,
      },
    });
    if (open >= codMaxOpenOrdersPerContact) {
      await replay();
      log.warn('checkout.cod_open_limit', { open });
      return {
        status: 'error',
        message: `There are already ${open} cash-on-delivery orders open under this email address. ${
          isRazorpayConfigured()
            ? 'Please pay online for this one, or wait until an earlier order arrives.'
            : 'Please write to us and we will arrange it with you.'
        }`,
      };
    }
  }

  // Locked in a fixed order, so two orders that share pieces cannot each take
  // one lock and wait for the other's.
  const lockOrder = [...lines].sort((a, b) => a.productId.localeCompare(b.productId));

  const place = (orderNumber: string) => prisma.$transaction(async (tx) => {
    // Re-check stock inside the transaction and decrement atomically. On a
    // one-of-one catalogue this is the difference between selling a piece once
    // and selling it twice.
    for (const line of lockOrder) {
      const updated = await tx.product.updateMany({
        where: { id: line.productId, stock: { gte: line.quantity }, status: 'ACTIVE' },
        data: { stock: { decrement: line.quantity } },
      });
      if (updated.count === 0) {
        throw new SoldOutError(line.name);
      }
    }

    const created = await tx.order.create({
      data: {
        number: orderNumber,
        userId: session?.user?.id ?? null,
        email: input.email,
        phone: input.phone,
        shipName: input.fullName,
        shipLine1: input.line1,
        shipLine2: input.line2 || null,
        shipCity: input.city,
        shipState: input.state,
        shipPostalCode: input.postalCode,
        shipCountry: input.country || 'India',
        subtotal: totals.subtotal,
        shipping: totals.shipping,
        total: totals.total,
        paymentMethod: input.paymentMethod,
        // COD orders are confirmed immediately; online orders wait for payment.
        status: input.paymentMethod === 'COD' ? 'CONFIRMED' : 'PENDING',
        paymentStatus: 'PENDING',
        confirmedAt: input.paymentMethod === 'COD' ? new Date() : null,
        customerNote: input.customerNote || null,
        idempotencyKey: key ?? null,
        items: {
          create: lines.map((l) => ({
            productId: l.productId,
            name: l.name,
            slug: l.slug,
            image: l.image,
            price: l.price,
            quantity: l.quantity,
          })),
        },
        events: {
          create: {
            status: input.paymentMethod === 'COD' ? 'CONFIRMED' : 'PENDING',
            message:
              input.paymentMethod === 'COD'
                ? 'Order received at the store in Srikalahasti. We will call to confirm before dispatch.'
                : 'Order created. Waiting for payment to complete.',
          },
        },
      },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

    if (input.saveAddress && session?.user?.id) {
      const address = {
        fullName: input.fullName,
        phone: input.phone,
        line1: input.line1,
        line2: input.line2 || null,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
        country: input.country || 'India',
      };
      const book = await tx.address.findMany({ where: { userId: session.user.id } });
      // A full book does not stop an order; the order carries its own snapshot.
      if (book.length < MAX_SAVED_ADDRESSES && !book.some((saved) => isSameAddress(saved, address))) {
        await tx.address.create({ data: { ...address, userId: session.user.id } });
      }
    }

    return created;
  });

  let order: Awaited<ReturnType<typeof place>> | { soldOut: string };
  try {
    order = await placeWithFreshNumber(place);
  } catch (error) {
    // Two submissions racing: the loser either hit the unique key or found the
    // piece already taken by the winner. If an order now exists for this token,
    // it is the buyer's own — show it, not an error about a sale that was theirs.
    await replay();
    if (isSoldOutError(error)) order = { soldOut: error.productName };
    else throw error;
  }

  if ('soldOut' in order) {
    log.warn('checkout.sold_out', { piece: order.soldOut });
    return {
      status: 'error',
      message: `${order.soldOut} sold while you were checking out. Nothing has been charged.`,
    };
  }

  log.info('checkout.placed', {
    order: order.number,
    method: input.paymentMethod,
    total: order.total,
    lines: lines.length,
  });

  // Receipt to the customer, notice to the store.
  //
  // Only for cash on delivery: an online order is not really an order until
  // the payment clears, and telling somebody their order is confirmed before
  // that would be a lie the webhook would then have to retract. The Razorpay
  // path sends the same mail from the payment handler.
  if (input.paymentMethod === 'COD') {
    await notifyOrderPlaced({
      number: order.number,
      email: order.email,
      shipName: order.shipName,
      shipLine1: order.shipLine1,
      shipLine2: order.shipLine2,
      shipCity: order.shipCity,
      shipState: order.shipState,
      shipPostalCode: order.shipPostalCode,
      subtotal: order.subtotal,
      shipping: order.shipping,
      total: order.total,
      paymentMethod: order.paymentMethod,
      items: lines.map((l) => ({ name: l.name, quantity: l.quantity, price: l.price })),
    });
  }

  revalidatePath('/cart');
  revalidatePath('/', 'layout');
  revalidateTag(CATALOGUE_TAG); // stock changed

  // Entitle this browser to read the order, so the confirmation URL does not
  // have to carry the email address that protects it.
  await grantOrderAccess(order.number);

  // redirect() throws internally, so it must be outside the transaction.
  redirect(`/checkout/confirmation/${order.number}`);
}

/**
 * Runs the order transaction, drawing a new number if one is already taken.
 *
 * Numbers are random, so a collision is possible in principle; the unique
 * constraint turns it into an error, and the whole transaction — stock
 * included — has rolled back by then, so trying again with a new number is safe.
 */
async function placeWithFreshNumber<T>(run: (orderNumber: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run(generateOrderNumber());
    } catch (error) {
      const collision =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        String(error.meta?.target ?? '').includes('number');
      if (!collision || attempt >= 4) throw error;
    }
  }
}
