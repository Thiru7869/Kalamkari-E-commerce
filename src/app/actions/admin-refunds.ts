'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { adminFailure, checkAdminWrite } from '@/lib/admin-guard';
import { log } from '@/lib/log';
import { prisma } from '@/lib/prisma';
import { revalidateCatalogue } from '@/lib/revalidate-catalogue';
import { refundRupeesToPaise } from '@/lib/refund-math';
import { moveReturn } from '@/lib/return-service';
import { recordManualRefund, retryRefund, startRazorpayRefund } from '@/lib/refunds';
import { orderNumberSchema } from '@/lib/schemas/order-number';

/*
  Admin actions for refunds and returns.

  Every one starts with checkAdminWrite(): a server action is a public POST
  endpoint, so the layout guard does not cover it. The only amount that comes
  from the browser is the one the admin typed, in rupees; it is converted once
  here and then checked against the database inside the refund transaction.
  Only async functions and types are exported — see lib/form-state.ts.
*/

export type AdminRefundResult = { ok: true; message: string } | { ok: false; error: string };

const refundFields = z.object({
  orderNumber: orderNumberSchema,
  amount: z.string().max(20),
  reason: z.string().trim().min(3, 'Say why the refund is being made.').max(300),
  note: z.string().trim().max(1000).optional(),
  returnRequestId: z.string().trim().max(40).optional().or(z.literal('')),
});

function revalidateOrder(orderNumber: string) {
  revalidatePath(`/admin/orders/${orderNumber}`);
  revalidatePath('/admin/orders');
  revalidatePath('/admin/returns');
  revalidatePath('/admin');
  revalidatePath('/account');
}

/** Ask Razorpay to refund part or all of an online payment. */
export async function startRefund(input: {
  orderNumber: string;
  amount: string;
  reason: string;
  note?: string;
  returnRequestId?: string;
}): Promise<AdminRefundResult> {
  const check = await checkAdminWrite('startRefund');
  if (!check.ok) return { ok: false, error: adminFailure(check) };

  const parsed = refundFields.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the refund details.' };

  const amount = refundRupeesToPaise(parsed.data.amount);
  if (amount === null) {
    return { ok: false, error: 'Enter the amount in rupees, for example 4850 or 4850.50.' };
  }

  const result = await startRazorpayRefund({
    orderNumber: parsed.data.orderNumber,
    amount,
    reason: parsed.data.reason,
    note: parsed.data.note,
    adminId: check.admin.id,
    returnRequestId: parsed.data.returnRequestId || null,
  });

  log.info('admin.refund_start', { admin: check.admin.id, order: parsed.data.orderNumber, ok: result.ok });
  revalidateOrder(parsed.data.orderNumber);
  return result.ok ? { ok: true, message: result.message } : result;
}

/** Record a refund the store paid itself, with the reference that proves it. */
export async function recordManualRefundAction(input: {
  orderNumber: string;
  amount: string;
  reason: string;
  note?: string;
  reference: string;
  returnRequestId?: string;
}): Promise<AdminRefundResult> {
  const check = await checkAdminWrite('recordManualRefund');
  if (!check.ok) return { ok: false, error: adminFailure(check) };

  const parsed = refundFields.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the refund details.' };

  const amount = refundRupeesToPaise(parsed.data.amount);
  if (amount === null) {
    return { ok: false, error: 'Enter the amount in rupees, for example 4850 or 4850.50.' };
  }

  const result = await recordManualRefund({
    orderNumber: parsed.data.orderNumber,
    amount,
    reason: parsed.data.reason,
    note: parsed.data.note,
    reference: String(input.reference ?? '').slice(0, 120),
    adminId: check.admin.id,
    returnRequestId: parsed.data.returnRequestId || null,
  });

  log.info('admin.refund_manual', { admin: check.admin.id, order: parsed.data.orderNumber, ok: result.ok });
  revalidateOrder(parsed.data.orderNumber);
  return result.ok ? { ok: true, message: result.message } : result;
}

/** Send again a refund whose outcome Razorpay never confirmed. */
export async function retryRefundAction(orderNumber: string, refundId: string): Promise<AdminRefundResult> {
  const check = await checkAdminWrite('retryRefund');
  if (!check.ok) return { ok: false, error: adminFailure(check) };

  const parsedNumber = orderNumberSchema.safeParse(orderNumber);
  if (!parsedNumber.success) return { ok: false, error: 'Order not found.' };

  // The refund must belong to the order named — an id alone is not enough.
  const owned = await prisma.refund.findFirst({
    where: { id: String(refundId).slice(0, 40), order: { number: parsedNumber.data } },
    select: { id: true },
  });
  if (!owned) return { ok: false, error: 'That refund is not on this order.' };

  const result = await retryRefund(owned.id);
  revalidateOrder(parsedNumber.data);
  return result.ok ? { ok: true, message: result.message } : result;
}

/** Move a return along: approve, reject, mark received, close. */
export async function moveReturnAction(input: {
  returnId: string;
  to: string;
  adminNote?: string;
  returnToStock?: boolean;
}): Promise<AdminRefundResult> {
  const check = await checkAdminWrite('moveReturn');
  if (!check.ok) return { ok: false, error: adminFailure(check) };

  const result = await moveReturn({
    returnId: String(input.returnId ?? '').slice(0, 40),
    to: String(input.to ?? ''),
    adminNote: input.adminNote ? String(input.adminNote).slice(0, 1000) : null,
    returnToStock: input.returnToStock === true,
  });

  log.info('admin.return_move', { admin: check.admin.id, return: input.returnId, to: input.to, ok: result.ok });
  revalidatePath('/admin/returns');
  revalidatePath('/admin');
  revalidatePath('/account');
  revalidateCatalogue();
  if (!result.ok) return result;
  return {
    ok: true,
    message: result.stockReturned
      ? 'Marked received, and the piece is back in the catalogue. The customer has been told.'
      : 'Done. The customer has been told.',
  };
}
