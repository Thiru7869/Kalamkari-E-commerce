import 'server-only';

import { revalidatePath, revalidateTag } from 'next/cache';
import { CATALOGUE_TAG } from '@/lib/catalogue-cache';
import { transitionOrder } from '@/lib/order-state';
import { notifyOrderCancelled } from '@/lib/mail';
import type { FormState } from '@/lib/form-state';

/**
 * A customer cancelling their own order, once the caller has proved it is
 * theirs: by session (`account.ts`) or by the signed guest-order cookie
 * (`guest-orders.ts`). One implementation so the two can never disagree about
 * what a customer may cancel, what they are told, or whether stock returns.
 *
 * The state service decides whether a customer may cancel from where the order
 * is *now* (only before anything is drawn), restocks in the same transaction,
 * and lets exactly one of any concurrent attempts through.
 */
export async function cancelAsCustomer(number: string, reason?: string): Promise<FormState> {
  const result = await transitionOrder({
    orderNumber: number,
    to: 'CANCELLED',
    actor: 'customer',
    note: reason ? `Cancelled at the customer's request — ${reason}` : "Cancelled at the customer's request.",
  });

  if (!result.ok) {
    if (result.reason === 'conflict') {
      return { status: 'error', message: 'This order just changed. Please reload and try again.' };
    }
    if (result.reason === 'not-found') return { status: 'error', message: 'That order could not be found.' };
    if (result.from === 'CANCELLED') return { status: 'error', message: 'That order is already cancelled.' };
    return {
      status: 'error',
      message:
        'This piece is already being worked on, so it cannot be cancelled here. Tell us what has changed and someone will reply.',
    };
  }

  const wasPaid = result.refundPending;
  await notifyOrderCancelled({ number: result.before.number, email: result.before.email }, wasPaid);

  revalidatePath('/account');
  revalidatePath('/orders/track');
  revalidatePath('/admin/orders');
  revalidatePath('/shop');
  revalidateTag(CATALOGUE_TAG); // the piece is back on sale
  return {
    status: 'success',
    message: wasPaid
      ? 'Cancelled. You had paid for this order, so a refund is due. The store will start it and email you once it has been sent.'
      : 'Cancelled. Nothing was charged.',
  };
}
