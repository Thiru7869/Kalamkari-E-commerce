'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { adminFailure, checkAdminWrite } from '@/lib/admin-guard';
import { ORDER_STATUSES, statusDescription, statusLabel } from '@/lib/orders';
import { transitionOrder } from '@/lib/order-state';
import { orderNumberSchema } from '@/lib/schemas/order-number';
import { log } from '@/lib/log';
import { revalidateCatalogue } from '@/lib/revalidate-catalogue';
import { toList } from '@/lib/serialize';
import { notifyOrderDispatched, notifyOrderCancelled, notifyOrderStatus } from '@/lib/mail';

type Result = { ok: true; message: string } | { ok: false; error: string };

/**
 * Every admin action goes through this. There is no other way in.
 *
 * It is `checkAdminWrite()`: the role check, then the `adminWrite` rate limit
 * per admin account. A refusal is logged with the action name and, when there
 * is a session, the user id — never an email address — so a probe of the admin
 * actions shows up. The caller gets the admin, or the failure to return as is.
 */
async function guard(action: string) {
  const check = await checkAdminWrite(action);
  if (check.ok) return { admin: check.admin, denied: null };
  return { admin: null, denied: { ok: false as const, error: adminFailure(check) } };
}

export async function updateOrderStatus(
  orderNumber: string,
  status: string,
  note?: string,
): Promise<Result> {
  const { admin, denied } = await guard('updateOrderStatus');
  if (denied) return denied;

  if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) {
    return { ok: false, error: 'Unknown status.' };
  }

  const parsedNumber = orderNumberSchema.safeParse(orderNumber);
  if (!parsedNumber.success) return { ok: false, error: 'Order not found.' };

  // Every status change goes through the one service: legal moves only, one
  // winner among concurrent callers, and stock returned exactly once.
  const result = await transitionOrder({
    orderNumber: parsedNumber.data,
    to: status,
    actor: 'admin',
    note: note?.trim() || undefined,
  });

  if (!result.ok) {
    switch (result.reason) {
      case 'not-found':
        return { ok: false, error: 'Order not found.' };
      case 'awaiting-payment':
        return { ok: false, error: 'This order is waiting for its online payment and cannot be confirmed by hand.' };
      case 'conflict':
        return { ok: false, error: 'Somebody changed this order just now. Reload and look again.' };
      default:
        return {
          ok: false,
          error: `An order that is ${statusLabel(result.from ?? '').toLowerCase()} cannot be moved to ${statusLabel(status).toLowerCase()}.`,
        };
    }
  }

  const { before } = result;

  // Tell the customer, for the transitions they would want to hear about.
  // A status the store moves through internally (PACKED) is not one of them —
  // an email per internal step trains people to stop reading them.
  const message = note?.trim() || statusDescription(status);

  if (status === 'SHIPPED') {
    await notifyOrderDispatched(
      { number: before.number, email: before.email, shipName: before.shipName },
      before.courier,
      before.trackingNumber,
    );
  } else if (status === 'CANCELLED') {
    await notifyOrderCancelled(
      { number: before.number, email: before.email },
      result.refundPending,
    );
  } else if (status === 'IN_PRODUCTION' || status === 'DELIVERED') {
    await notifyOrderStatus({ number: before.number, email: before.email }, status, message);
  }

  log.info('admin.order_status', { admin: admin.id, order: before.number, from: before.status, to: status });
  revalidatePath('/admin');
  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${before.number}`);
  revalidatePath('/');
  return { ok: true, message: `Order marked ${statusLabel(status).toLowerCase()}.` };
}

export async function updateShipping(
  orderNumber: string,
  courier: string,
  trackingNumber: string,
): Promise<Result> {
  const { admin, denied } = await guard('updateShipping');
  if (denied) return denied;

  await prisma.order.update({
    where: { number: orderNumber },
    data: {
      courier: courier.trim() || null,
      trackingNumber: trackingNumber.trim() || null,
    },
  });

  log.info('admin.shipping_saved', { admin: admin.id, order: orderNumber });
  revalidatePath(`/admin/orders/${orderNumber}`);
  return { ok: true, message: 'Courier details saved.' };
}

export async function markEnquiryHandled(id: string, handled: boolean): Promise<Result> {
  const { admin, denied } = await guard('markEnquiryHandled');
  if (denied) return denied;

  await prisma.enquiry.update({ where: { id }, data: { handled } });
  log.info('admin.enquiry_handled', { admin: admin.id, enquiry: id, handled });
  revalidatePath('/admin/enquiries');
  return { ok: true, message: handled ? 'Marked as handled.' : 'Reopened.' };
}

export async function setProductStatus(id: string, status: string): Promise<Result> {
  const { admin, denied } = await guard('setProductStatus');
  if (denied) return denied;

  if (!['ACTIVE', 'DRAFT', 'ARCHIVED'].includes(status)) {
    return { ok: false, error: 'Unknown status.' };
  }

  const product = await prisma.product.findUnique({
    where: { id },
    select: { slug: true, images: true, category: { select: { slug: true } } },
  });
  if (!product) return { ok: false, error: 'That piece no longer exists.' };
  // A live piece with no photograph would show a placeholder to every buyer.
  if (status === 'ACTIVE' && toList(product.images).length === 0) {
    return { ok: false, error: 'Add a photograph before making this piece live.' };
  }

  await prisma.product.update({ where: { id }, data: { status } });
  log.info('admin.product_status', { admin: admin.id, product: id, to: status });
  revalidateCatalogue({ slug: product.slug, categorySlug: product.category.slug });
  return { ok: true, message: 'Updated.' };
}

type StockResult = { ok: true; message: string } | { ok: false; error: string; currentStock?: number };

/**
 * The quick stock edit in the catalogue table.
 *
 * `expectedStock` is the figure the row was showing when it was edited. The write
 * is a conditional `updateMany`, as at checkout, so the database decides: if a
 * sale, a restock or another admin changed the figure meanwhile, nothing is
 * written and the current figure comes back for the row to show. Without this a
 * page opened before a sale could put a sold piece back on sale.
 */
export async function setProductStock(id: string, stock: number, expectedStock: number): Promise<StockResult> {
  const { admin, denied } = await guard('setProductStock');
  if (denied) return denied;

  if (!Number.isInteger(stock) || stock < 0 || stock > 999) {
    return { ok: false, error: 'Stock must be a whole number between 0 and 999.' };
  }
  // No upper limit of 999 here: it only has to be a value the column could hold.
  if (!Number.isInteger(expectedStock) || expectedStock < 0 || expectedStock > 2_147_483_647) {
    return { ok: false, error: 'This page is out of date. Reload it and try again.' };
  }

  const product = await prisma.product.findUnique({
    where: { id },
    select: { slug: true, category: { select: { slug: true } } },
  });
  if (!product) return { ok: false, error: 'That piece no longer exists.' };

  const changed = await prisma.product.updateMany({ where: { id, stock: expectedStock }, data: { stock } });
  if (changed.count === 0) {
    const now = await prisma.product.findUnique({ where: { id }, select: { stock: true } });
    if (!now) return { ok: false, error: 'That piece no longer exists.' };
    log.warn('admin.product_stock_stale', { admin: admin.id, product: id, expected: expectedStock, current: now.stock });
    revalidatePath('/admin/products');
    return {
      ok: false,
      error: `The stock changed while you were editing. It is now ${now.stock}. Nothing was saved.`,
      currentStock: now.stock,
    };
  }

  log.info('admin.product_stock', { admin: admin.id, product: id, stock });
  revalidateCatalogue({ slug: product.slug, categorySlug: product.category.slug });
  return { ok: true, message: 'Stock updated.' };
}
