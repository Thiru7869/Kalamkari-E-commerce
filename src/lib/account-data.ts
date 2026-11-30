import 'server-only';

import { prisma } from '@/lib/prisma';
import { OPEN_RETURN_STATUSES } from '@/lib/returns';

/**
 * What the store holds about a signed-in customer, and how it lets go of it.
 *
 * Both functions take the caller's own id and nothing else: the id comes from
 * the session in the action or route handler, never from the request, so there
 * is no parameter an attacker could change to name somebody else.
 *
 * Money in the export is integer paise, like everywhere else; it is data about
 * the person, not display text.
 */

/** Orders in these states are finished. Anything else is still being fulfilled. */
export const SETTLED_ORDER_STATUSES = ['DELIVERED', 'CANCELLED'] as const;

/* -------------------------------------------------------------------------- */
/* Export                                                                      */
/* -------------------------------------------------------------------------- */

export async function buildAccountExport(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
      accounts: { select: { provider: true } },
    },
  });
  if (!user) return null;

  const email = user.email;

  const [addresses, orders, wishlist, reviews, commissions, enquiries, subscriber] = await Promise.all([
    prisma.address.findMany({
      where: { userId },
      orderBy: { id: 'asc' },
      select: {
        fullName: true,
        phone: true,
        line1: true,
        line2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        isDefault: true,
      },
    }),
    prisma.order.findMany({
      where: { userId },
      orderBy: { placedAt: 'asc' },
      select: {
        number: true,
        placedAt: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        email: true,
        phone: true,
        shipName: true,
        shipLine1: true,
        shipLine2: true,
        shipCity: true,
        shipState: true,
        shipPostalCode: true,
        shipCountry: true,
        subtotal: true,
        shipping: true,
        discount: true,
        total: true,
        courier: true,
        trackingNumber: true,
        customerNote: true,
        confirmedAt: true,
        shippedAt: true,
        deliveredAt: true,
        cancelledAt: true,
        items: { select: { name: true, slug: true, price: true, quantity: true } },
        events: { orderBy: { createdAt: 'asc' }, select: { status: true, message: true, createdAt: true } },
        refunds: {
          where: { status: { in: ['PROCESSED', 'MANUAL'] } },
          select: { amount: true, status: true, processedAt: true },
        },
        returns: {
          select: { reason: true, status: true, requestedAt: true, decidedAt: true, receivedAt: true },
        },
      },
    }),
    prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true, product: { select: { name: true, slug: true } } },
    }),
    prisma.review.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { rating: true, title: true, body: true, verified: true, createdAt: true, product: { select: { name: true, slug: true } } },
    }),
    prisma.commissionRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: {
        name: true,
        email: true,
        phone: true,
        pieceType: true,
        fabric: true,
        brief: true,
        budgetMin: true,
        budgetMax: true,
        timeline: true,
        status: true,
        createdAt: true,
        attachments: { select: { filename: true, mimeType: true, size: true } },
      },
    }),
    // Enquiries are not linked to an account, only to the address written on
    // them; the account's own address is the only key we use, so this can
    // return nothing but the caller's messages.
    email
      ? prisma.enquiry.findMany({
          where: { email: { equals: email, mode: 'insensitive' } },
          orderBy: { createdAt: 'asc' },
          select: { name: true, subject: true, message: true, createdAt: true },
        })
      : Promise.resolve([]),
    email
      ? prisma.newsletterSubscriber.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
          select: { createdAt: true },
        })
      : Promise.resolve(null),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    note: 'Money amounts are in paise (1 rupee = 100 paise).',
    account: {
      name: user.name,
      email: user.email,
      phone: user.phone,
      createdAt: user.createdAt,
      signInMethods: ['email', ...user.accounts.map((a) => a.provider)],
    },
    addresses,
    orders,
    wishlist: wishlist.map((w) => ({ piece: w.product.name, slug: w.product.slug, savedAt: w.createdAt })),
    reviews: reviews.map((r) => ({
      piece: r.product.name,
      slug: r.product.slug,
      rating: r.rating,
      title: r.title,
      body: r.body,
      verifiedPurchase: r.verified,
      writtenAt: r.createdAt,
    })),
    commissions,
    enquiries,
    newsletter: { subscribed: Boolean(subscriber), since: subscriber?.createdAt ?? null },
  };
}

/* -------------------------------------------------------------------------- */
/* Deletion                                                                    */
/* -------------------------------------------------------------------------- */

export type DeleteAccountResult =
  | { ok: true; email: string | null; productSlugs: string[] }
  | {
      ok: false;
      reason: 'not-found' | 'admin' | 'email-mismatch' | 'open-orders' | 'open-returns';
      count?: number;
    };

/** Case-insensitive, whitespace-tolerant comparison of a retyped address. */
export function emailsMatch(typed: string, actual: string | null): boolean {
  if (!actual) return false;
  return typed.trim().toLowerCase() === actual.trim().toLowerCase();
}

/**
 * Erase an account, and keep what the store is obliged or entitled to keep.
 *
 * Erased: sign-in links and sessions, saved addresses, the bag, the wishlist,
 * reviews, the newsletter subscription, and the account row itself.
 *
 * **Retained, and detached from the person's account:** orders (with their
 * address and item snapshots, refunds and timeline) and custom design requests.
 * Orders are the store's accounting record and the evidence in any dispute;
 * their `userId` is set to null explicitly so no row still points at an
 * account that no longer exists. They remain findable by order number and the
 * email on them, exactly as a guest's are.
 *
 * Reviews are deleted rather than anonymised: a review is the person's own
 * writing, and `Review.userId` is required, so "anonymous" would have meant a
 * placeholder user. Deleting one also takes its stars out of the piece's
 * running average, in the same transaction, or the average would drift from
 * the reviews it summarises.
 *
 * The user row is locked first. An order insert takes a share lock on the user
 * it references, so a checkout in flight either finishes before this check
 * (and is counted by it) or waits until the account is gone and fails cleanly.
 */
export async function deleteAccount(userId: string, typedEmail: string): Promise<DeleteAccountResult> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;

    const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true, role: true } });
    if (!user) return { ok: false, reason: 'not-found' } as const;
    if (user.role === 'ADMIN') return { ok: false, reason: 'admin' } as const;
    if (!emailsMatch(typedEmail, user.email)) return { ok: false, reason: 'email-mismatch' } as const;

    const openOrders = await tx.order.count({
      where: { userId, status: { notIn: [...SETTLED_ORDER_STATUSES] } },
    });
    if (openOrders > 0) return { ok: false, reason: 'open-orders', count: openOrders } as const;

    const openReturns = await tx.returnRequest.count({
      where: { order: { userId }, status: { in: [...OPEN_RETURN_STATUSES] } },
    });
    if (openReturns > 0) return { ok: false, reason: 'open-returns', count: openReturns } as const;

    // Reviews: take their stars out of each piece's average, then delete them.
    const reviews = await tx.review.findMany({
      where: { userId },
      select: { rating: true, product: { select: { id: true, slug: true } } },
    });
    const byProduct = new Map<string, { slug: string; sum: number; count: number }>();
    for (const review of reviews) {
      const entry = byProduct.get(review.product.id) ?? { slug: review.product.slug, sum: 0, count: 0 };
      entry.sum += review.rating;
      entry.count += 1;
      byProduct.set(review.product.id, entry);
    }
    for (const [id, entry] of byProduct) {
      await tx.product.update({
        where: { id },
        data: { ratingSum: { decrement: entry.sum }, ratingCount: { decrement: entry.count } },
      });
    }
    await tx.review.deleteMany({ where: { userId } });

    if (user.email) {
      await tx.newsletterSubscriber.deleteMany({
        where: { email: { equals: user.email, mode: 'insensitive' } },
      });
    }

    // Detach, explicitly, what is kept. `addressId` too: the address book is
    // about to go, and an order carries its own copy of the address.
    await tx.order.updateMany({ where: { userId }, data: { userId: null, addressId: null } });
    await tx.commissionRequest.updateMany({ where: { userId }, data: { userId: null } });

    // Sessions, accounts, addresses, the cart and the wishlist cascade.
    await tx.user.delete({ where: { id: userId } });

    return { ok: true, email: user.email, productSlugs: [...byProduct.values()].map((e) => e.slug) } as const;
  });
}
