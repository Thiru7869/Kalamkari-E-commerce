'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { hasOrderAccess } from '@/lib/order-access';
import { cancelAsCustomer } from '@/lib/customer-cancel';
import { openReturn } from '@/lib/return-service';
import { cancelOrderSchema, returnRequestSchema } from '@/lib/validation';
import { limitByIp, RATE_LIMITED_MESSAGE } from '@/lib/rate-limit';
import type { FormState } from '@/lib/form-state';

/**
 * Cancelling or raising a problem with an order placed WITHOUT an account.
 *
 * Signed-in customers do this from /account (`account.ts`). A guest had no way
 * to do either and had to write in. The proof of ownership here is the signed
 * `svl_orders` cookie the browser is given at checkout and by the tracking
 * lookup, which requires the order number *and* the email it was placed with
 * (`order-access.ts`). The order number alone is never enough.
 *
 * Only orders that belong to no account are reachable this way: an order on an
 * account is that account's to act on, and its owner is told to sign in.
 */

function fieldErrors(error: import('zod').ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !out[key]) out[key] = issue.message;
  }
  return out;
}

const NO_ACCESS =
  'Look the order up again with its reference and email to manage it here, or sign in if it is on your account.';

/** The order, if this browser holds a grant for it and it is a guest order. */
async function guestOrder(number: string) {
  if (!(await hasOrderAccess(number))) return { ok: false as const, message: NO_ACCESS };
  const order = await prisma.order.findUnique({
    where: { number: number.toUpperCase() },
    select: { number: true, userId: true },
  });
  if (!order) return { ok: false as const, message: NO_ACCESS };
  if (order.userId) {
    return { ok: false as const, message: 'This order is on an account. Sign in to manage it from your account page.' };
  }
  return { ok: true as const, number: order.number };
}

export async function cancelGuestOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await limitByIp('guestOrderWrite')).ok) return { status: 'error', message: RATE_LIMITED_MESSAGE };

  const parsed = cancelOrderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { status: 'error', message: 'Please check the highlighted fields.', errors: fieldErrors(parsed.error) };
  }

  const order = await guestOrder(parsed.data.number);
  if (!order.ok) return { status: 'error', message: order.message };

  return cancelAsCustomer(order.number, parsed.data.reason);
}

export async function requestGuestReturn(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await limitByIp('returnRequest')).ok) return { status: 'error', message: RATE_LIMITED_MESSAGE };

  const parsed = returnRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { status: 'error', message: 'Please check the highlighted fields.', errors: fieldErrors(parsed.error) };
  }

  const order = await guestOrder(parsed.data.number);
  if (!order.ok) return { status: 'error', message: order.message };

  const result = await openReturn({ orderNumber: order.number, userId: null, reason: parsed.data.reason });
  if (!result.ok) {
    const message = {
      'not-found': NO_ACCESS,
      'not-delivered': 'This order has not been delivered yet. If something looks wrong, please write to us.',
      'window-closed': `Returns can be opened within ${result.days} days of delivery, and that time has passed for this order. Please write to us and someone will look at it.`,
      'already-open': 'A return is already open on this order. The store will reply to it.',
      'already-returned':
        'A piece from this order has already come back to us, so it cannot be returned again. Please write to us if something is still wrong.',
    }[result.reason];
    return { status: 'error', message };
  }

  revalidatePath('/orders/track');
  revalidatePath('/admin/orders');
  return {
    status: 'success',
    message:
      'Your message is with the store. Someone will read it and reply by email — please keep the piece and its wrapping as they arrived until you hear back.',
  };
}
