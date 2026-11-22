import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { log } from '@/lib/log';
import { formatPrice } from '@/lib/utils';
import { createRazorpayRefund, isRazorpayConfigured, type RazorpayRefund } from '@/lib/payments';
import {
  checkRefundAmount,
  paidAmount,
  paymentStatusAfterRefund,
  summariseRefunds,
} from '@/lib/refund-math';
import { notifyRefundCompleted, notifyRefundFailed, notifyRefundInitiated } from '@/lib/mail';

/**
 * Money going back to a customer.
 *
 * Four rules, each there because the opposite loses money or lies about it:
 *
 *  1. **`REFUNDED` is written only when money has moved** — Razorpay confirmed
 *     it, or an admin recorded a manual payment with its reference. Asking for a
 *     refund writes a `PENDING` row and changes nothing about the order's
 *     payment status. The order says `REFUND_PENDING` until then.
 *  2. **Two clicks cannot refund the same money twice.** The order row is
 *     locked (`FOR UPDATE`), the amount is checked against what has been paid
 *     less every refund not known to have failed, and the new row is written —
 *     all in one transaction. The second click waits, then sees the first
 *     one's reservation and is refused.
 *  3. **No HTTP call while a transaction is open.** The reservation commits,
 *     then Razorpay is called. If the call's outcome is unknown the row stays
 *     `PENDING` and the amount stays reserved: treating it as failed could let
 *     the same money be refunded again. The row id is the Razorpay idempotency
 *     key, so retrying is safe, and the webhook reconciles it either way.
 *  4. **Every outcome is claimed with a conditional update**, so the receipt for
 *     "refund sent" goes out once however many times the confirmation arrives.
 */

export type RefundResult =
  | { ok: true; refundId: string; status: 'PENDING' | 'PROCESSED' | 'MANUAL'; message: string }
  | { ok: false; error: string };

type OrderForRefund = {
  id: string;
  number: string;
  email: string;
  total: number;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  razorpayPaymentId: string | null;
};

const ORDER_SELECT = {
  id: true,
  number: true,
  email: true,
  total: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  razorpayPaymentId: true,
} as const;

/** Row-locks the order so concurrent refunds on it are taken one at a time. */
async function lockOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
}

/**
 * Recomputes the order's payment status from its refunds. Moves it forward only
 * (to PARTIALLY_REFUNDED or REFUNDED); it never writes anything on a failure.
 */
async function syncPaymentStatus(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  const order = await tx.order.findUnique({ where: { id: orderId }, select: ORDER_SELECT });
  if (!order) return;
  const refunds = await tx.refund.findMany({ where: { orderId }, select: { amount: true, status: true } });
  const paid = paidAmount(order);
  const summary = summariseRefunds(paid, refunds);
  const next = paymentStatusAfterRefund(paid, summary.refunded);
  if (next && next !== order.paymentStatus) {
    await tx.order.update({ where: { id: orderId }, data: { paymentStatus: next } });
  }
}

type Reserved = { refund: { id: string; amount: number }; order: OrderForRefund };

/** Checks the amount and writes the row, under the order lock. */
async function reserve(params: {
  orderNumber: string;
  amount: number;
  reason: string;
  note?: string | null;
  adminId: string;
  returnRequestId?: string | null;
  manual?: { reference: string };
}): Promise<{ ok: true; value: Reserved } | { ok: false; error: string }> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.order.findUnique({
      where: { number: params.orderNumber },
      select: { id: true },
    });
    if (!found) return { ok: false as const, error: 'Order not found.' };

    await lockOrder(tx, found.id);
    const order = await tx.order.findUnique({ where: { id: found.id }, select: ORDER_SELECT });
    if (!order) return { ok: false as const, error: 'Order not found.' };

    if (params.returnRequestId) {
      const owned = await tx.returnRequest.findFirst({
        where: { id: params.returnRequestId, orderId: order.id },
        select: { id: true },
      });
      if (!owned) return { ok: false as const, error: 'That return is not on this order.' };
    }

    if (!params.manual) {
      if (order.paymentMethod !== 'RAZORPAY' || !order.razorpayPaymentId) {
        return {
          ok: false as const,
          error: 'This payment did not go through Razorpay. Record a manual refund instead.',
        };
      }
    }

    const refunds = await tx.refund.findMany({
      where: { orderId: order.id },
      select: { amount: true, status: true },
    });
    const summary = summariseRefunds(paidAmount(order), refunds);
    const checked = checkRefundAmount(params.amount, summary);
    if (!checked.ok) return { ok: false as const, error: checked.error };

    const refund = await tx.refund.create({
      data: {
        orderId: order.id,
        amount: checked.amount,
        status: params.manual ? 'MANUAL' : 'PENDING',
        reason: params.reason,
        note: params.note?.trim() || null,
        reference: params.manual?.reference ?? null,
        initiatedBy: params.adminId,
        returnRequestId: params.returnRequestId ?? null,
        processedAt: params.manual ? new Date() : null,
      },
      select: { id: true, amount: true },
    });

    if (params.manual) {
      await syncPaymentStatus(tx, order.id);
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          status: order.status,
          message: `A refund of ${formatPrice(refund.amount)} was paid to the customer by the store (reference recorded).`,
        },
      });
    }

    return { ok: true as const, value: { refund, order } };
  });
}

/**
 * Records a refund the store paid outside Razorpay — cash order, bank transfer,
 * or money refunded from the Razorpay dashboard by hand. The reference is
 * required: it is what lets anyone find the payment later.
 */
export async function recordManualRefund(params: {
  orderNumber: string;
  amount: number;
  reason: string;
  note?: string | null;
  reference: string;
  adminId: string;
  returnRequestId?: string | null;
}): Promise<RefundResult> {
  const reference = params.reference.trim();
  if (reference.length < 3) {
    return { ok: false, error: 'A manual refund needs a reference, such as a transfer or UPI id.' };
  }

  const reserved = await reserve({ ...params, manual: { reference } });
  if (!reserved.ok) return reserved;
  const { refund, order } = reserved.value;

  log.info('refund.manual_recorded', { order: order.number, refund: refund.id, amount: refund.amount });
  await notifyRefundCompleted({ number: order.number, email: order.email }, refund.amount, true, reference);
  return {
    ok: true,
    refundId: refund.id,
    status: 'MANUAL',
    message: `Recorded a manual refund of ${formatPrice(refund.amount)} and told the customer.`,
  };
}

/** Starts a refund through Razorpay. */
export async function startRazorpayRefund(params: {
  orderNumber: string;
  amount: number;
  reason: string;
  note?: string | null;
  adminId: string;
  returnRequestId?: string | null;
}): Promise<RefundResult> {
  if (!isRazorpayConfigured()) {
    return { ok: false, error: 'Razorpay is not configured on this deployment, so it cannot be asked to refund.' };
  }

  const reserved = await reserve(params);
  if (!reserved.ok) return reserved;

  log.info('refund.requested', {
    order: reserved.value.order.number,
    refund: reserved.value.refund.id,
    amount: reserved.value.refund.amount,
  });
  return submitToRazorpay(reserved.value.refund.id);
}

/** Retries a refund whose outcome was never learned. Safe: the row id is the idempotency key. */
export async function retryRefund(refundId: string): Promise<RefundResult> {
  const row = await prisma.refund.findUnique({
    where: { id: refundId },
    select: { status: true, razorpayRefundId: true },
  });
  if (!row) return { ok: false, error: 'Refund not found.' };
  if (row.status !== 'PENDING' || row.razorpayRefundId) {
    return { ok: false, error: 'This refund is already with Razorpay; there is nothing to retry.' };
  }
  return submitToRazorpay(refundId);
}

async function submitToRazorpay(refundId: string): Promise<RefundResult> {
  const row = await prisma.refund.findUnique({
    where: { id: refundId },
    select: {
      id: true,
      amount: true,
      status: true,
      orderId: true,
      order: { select: { number: true, email: true, status: true, razorpayPaymentId: true } },
    },
  });
  if (!row || row.status !== 'PENDING' || !row.order.razorpayPaymentId) {
    return { ok: false, error: 'This refund cannot be sent.' };
  }

  const result = await createRazorpayRefund({
    paymentId: row.order.razorpayPaymentId,
    amountInPaise: row.amount,
    idempotencyKey: row.id,
    orderNumber: row.order.number,
  });

  if (result.outcome === 'rejected') {
    await markRefundFailed(row.id, result.reason, { notifyStore: false });
    log.error('refund.rejected', { order: row.order.number, refund: row.id });
    return { ok: false, error: `Razorpay refused the refund: ${result.reason}` };
  }

  if (result.outcome === 'unknown') {
    // Not failed. The amount stays reserved until the webhook or a retry settles it.
    log.error('refund.outcome_unknown', { order: row.order.number, refund: row.id, reason: result.reason });
    return {
      ok: false,
      error:
        'Razorpay did not give a clear answer, so the refund may or may not have been created. The amount is held. Press retry, or wait for Razorpay\'s confirmation.',
    };
  }

  const { refund } = result;
  // Attach the provider's id, and learn whether this call is still the first to
  // see the refund (the webhook may already have settled it).
  const attached = await prisma.refund.updateMany({
    where: { id: row.id, razorpayRefundId: null, status: 'PENDING' },
    data: { razorpayRefundId: refund.id },
  });

  if (refund.status === 'processed') {
    await markRefundProcessed(row.id, refund.id);
    return {
      ok: true,
      refundId: row.id,
      status: 'PROCESSED',
      message: `Razorpay processed the refund of ${formatPrice(row.amount)}.`,
    };
  }
  if (refund.status === 'failed') {
    await markRefundFailed(row.id, 'Razorpay reported the refund as failed.', { notifyStore: false });
    return { ok: false, error: 'Razorpay reported the refund as failed.' };
  }

  if (attached.count === 1) {
    await prisma.orderEvent.create({
      data: {
        orderId: row.orderId,
        status: row.order.status,
        message: `A refund of ${formatPrice(row.amount)} was started. The customer will be told once Razorpay confirms it has been sent.`,
      },
    });
    await notifyRefundInitiated({ number: row.order.number, email: row.order.email }, row.amount);
  }
  log.info('refund.accepted', { order: row.order.number, refund: row.id });
  return {
    ok: true,
    refundId: row.id,
    status: 'PENDING',
    message: `Razorpay accepted the refund of ${formatPrice(row.amount)}. It is pending until Razorpay confirms it.`,
  };
}

/**
 * The provider confirmed the money has gone. Claims the row once; the winner
 * updates the order, writes the timeline and sends the customer their receipt.
 */
export async function markRefundProcessed(refundId: string, razorpayRefundId?: string): Promise<boolean> {
  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.refund.updateMany({
      where: { id: refundId, status: 'PENDING' },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
        ...(razorpayRefundId ? { razorpayRefundId } : {}),
      },
    });
    if (claim.count === 0) return null;

    const refund = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      select: { amount: true, orderId: true, order: { select: { number: true, email: true, status: true } } },
    });
    await lockOrder(tx, refund.orderId);
    await syncPaymentStatus(tx, refund.orderId);
    await tx.orderEvent.create({
      data: {
        orderId: refund.orderId,
        status: refund.order.status,
        message: `A refund of ${formatPrice(refund.amount)} was confirmed by the payment provider and is on its way to the customer.`,
      },
    });
    return refund;
  });

  if (!claimed) return false;
  log.info('refund.processed', { order: claimed.order.number, refund: refundId });
  await notifyRefundCompleted(
    { number: claimed.order.number, email: claimed.order.email },
    claimed.amount,
    false,
    null,
  );
  return true;
}

/**
 * The refund did not happen. Frees the reserved amount so it can be tried
 * again, and tells the store — the customer is not told, because nothing has
 * changed for them.
 */
export async function markRefundFailed(
  refundId: string,
  reason: string,
  options: { notifyStore: boolean },
): Promise<boolean> {
  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.refund.updateMany({
      where: { id: refundId, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason.slice(0, 300) },
    });
    if (claim.count === 0) return null;
    const refund = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      select: { amount: true, orderId: true, order: { select: { number: true, status: true } } },
    });
    await tx.orderEvent.create({
      data: {
        orderId: refund.orderId,
        status: refund.order.status,
        message: `A refund of ${formatPrice(refund.amount)} did not go through. It has not been sent; the store will try again.`,
      },
    });
    return refund;
  });

  if (!claimed) return false;
  log.error('refund.failed', { order: claimed.order.number, refund: refundId });
  if (options.notifyStore) {
    await notifyRefundFailed({ orderNumber: claimed.order.number, amount: claimed.amount, reason });
  }
  return true;
}

/**
 * Applies a Razorpay refund webhook. Idempotent: every step is a conditional
 * claim, so a redelivery changes nothing.
 *
 * Finds the row by Razorpay's refund id, then by the id we put in the refund's
 * notes (the webhook can arrive before our own call has returned), and finally
 * by the payment id — a refund made by hand from the Razorpay dashboard has no
 * row of ours, and is recorded so the order does not keep saying money is owed.
 */
export async function applyRefundEvent(params: {
  event: string;
  refund: RazorpayRefund;
}): Promise<'applied' | 'ignored'> {
  const { refund, event } = params;
  const noted = Array.isArray(refund.notes) ? undefined : refund.notes?.refundId;

  let row = await prisma.refund.findUnique({
    where: { razorpayRefundId: refund.id },
    select: { id: true, razorpayRefundId: true },
  });
  if (!row && noted) {
    row = await prisma.refund.findUnique({ where: { id: noted }, select: { id: true, razorpayRefundId: true } });
    if (row && !row.razorpayRefundId) {
      await prisma.refund.updateMany({
        where: { id: row.id, razorpayRefundId: null },
        data: { razorpayRefundId: refund.id },
      });
    }
  }

  if (!row) {
    if (!refund.payment_id) return 'ignored';
    const order = await prisma.order.findFirst({
      where: { razorpayPaymentId: refund.payment_id },
      select: { id: true, number: true },
    });
    if (!order || !Number.isInteger(refund.amount) || refund.amount <= 0) return 'ignored';
    try {
      row = await prisma.refund.create({
        data: {
          orderId: order.id,
          amount: refund.amount,
          status: 'PENDING',
          razorpayRefundId: refund.id,
          reason: 'Issued from the Razorpay dashboard',
        },
        select: { id: true, razorpayRefundId: true },
      });
      log.warn('refund.dashboard_recorded', { order: order.number, refund: row.id });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      row = await prisma.refund.findUnique({
        where: { razorpayRefundId: refund.id },
        select: { id: true, razorpayRefundId: true },
      });
      if (!row) return 'ignored';
    }
  }

  if (event === 'refund.processed') {
    await markRefundProcessed(row.id, refund.id);
    return 'applied';
  }
  if (event === 'refund.failed') {
    await markRefundFailed(row.id, 'Razorpay reported the refund as failed.', { notifyStore: true });
    return 'applied';
  }
  return 'applied';
}
