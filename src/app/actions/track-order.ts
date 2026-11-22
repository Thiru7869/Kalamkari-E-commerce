'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { grantOrderAccess } from '@/lib/order-access';
import { limitByIp, limitByKey, RATE_LIMITED_MESSAGE } from '@/lib/rate-limit';
import { trackOrderSchema } from '@/lib/validation';
import type { FormState } from '@/lib/form-state';

const NOT_FOUND =
  'We could not find an order with that reference and email. Check both — the reference looks like SVL-2A7F4C.';

/**
 * A guest's way in to their own order.
 *
 * The page used to take the reference *and the email* from the URL. That works,
 * but the email then sits in browser history, in the server's access log and in
 * any analytics that records page URLs. This takes the same two facts in a POST
 * body instead, and on a match grants the same short-lived signed cookie that
 * checkout grants, then redirects to a URL carrying only the reference. A
 * reference alone reveals nothing: the page needs the cookie (or a session) to
 * show the order.
 *
 * The link in older emails and bookmarks, `/orders/track?number=…&email=…`, still
 * works and is limited by the middleware. Both routes share the per-address and
 * per-order limits, so a guess costs the same either way.
 *
 * Wrong reference and wrong email get the same answer.
 */
export async function lookupOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = trackOrderSchema.safeParse({
    number: String(formData.get('number') ?? '').trim().toUpperCase(),
    email: String(formData.get('email') ?? '').trim(),
  });
  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues[0]?.message ?? NOT_FOUND };
  }

  const [byAddress, byOrder] = await Promise.all([
    limitByIp('track'),
    limitByKey('trackNumber', parsed.data.number),
  ]);
  if (!byAddress.ok || !byOrder.ok) return { status: 'error', message: RATE_LIMITED_MESSAGE };

  const order = await prisma.order.findFirst({
    where: { number: parsed.data.number, email: parsed.data.email },
    select: { number: true },
  });
  if (!order) return { status: 'error', message: NOT_FOUND };

  await grantOrderAccess(order.number);
  redirect(`/orders/track?number=${encodeURIComponent(order.number)}`);
}
