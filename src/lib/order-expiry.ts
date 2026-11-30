import 'server-only';

import { prisma } from '@/lib/prisma';
import { transitionOrder } from '@/lib/order-state';
import { fetchRazorpayOrderPayments, isRazorpayConfigured } from '@/lib/payments';
import { unpaidOrderHoldMinutes } from '@/content/policy';
import { log } from '@/lib/log';

/**
 * Releasing online orders that were never paid.
 *
 * Checkout takes a piece off sale the moment an online order is placed, before
 * any money moves. Nothing used to put it back: a visitor who closed the
 * payment window held a one-of-one piece off sale indefinitely. This cancels
 * such orders through `transitionOrder` (actor `system`), which restocks the
 * lines in the same transaction and writes the timeline event.
 *
 * It errs towards keeping the hold. An order is released only when:
 *  - it is still PENDING, paid online, unpaid (PENDING or FAILED), and older
 *    than the hold; and
 *  - if it has a Razorpay order, Razorpay *answered* and listed no payment in
 *    any state other than `failed`. A captured or authorised payment whose
 *    webhook is late keeps the order; so does any unclear answer.
 *
 * Razorpay is never called inside a transaction. The cancel itself re-checks
 * every condition in its conditional claim, so a payment confirmed between the
 * check and the cancel makes the cancel a no-op rather than cancelling a paid
 * order. A payment that arrives after a release goes down the existing
 * late-payment path (`recordLatePayment`), which alerts the store.
 */

export type ExpirySummary = {
  examined: number;
  released: string[];
  kept: { number: string; reason: string }[];
};

type Candidate = { id: string; number: string; razorpayOrderId: string | null };

/** Payment states that mean money may have moved or be about to. */
const LIVE_PAYMENT = (status: string) => status !== 'failed';

const BATCH = 50;
/**
 * Most orders examined in one run, so a run stays inside the function's time
 * limit. Orders that are kept (an unclear Razorpay answer, say) are paged past,
 * so they can never crowd newer ones out of every run.
 */
const MAX_PER_RUN = 200;

export async function expireUnpaidOrders(
  options: { now?: Date; holdMinutes?: number } = {},
): Promise<ExpirySummary> {
  const now = options.now ?? new Date();
  const cutoff = new Date(now.getTime() - (options.holdMinutes ?? unpaidOrderHoldMinutes) * 60_000);
  // The claim's conditions; `transitionOrder` adds the status itself.
  const guard = {
    paymentMethod: 'RAZORPAY',
    paymentStatus: { in: ['PENDING', 'FAILED'] },
    placedAt: { lt: cutoff },
  };

  const summary: ExpirySummary = { examined: 0, released: [], kept: [] };
  const seen: string[] = [];

  const keep = (number: string, reason: string) => {
    summary.kept.push({ number, reason });
    log.warn('order.expiry_kept', { order: number, reason });
  };

  async function releaseIfUnpaid(order: Candidate) {
    if (order.razorpayOrderId) {
      if (!isRazorpayConfigured()) return keep(order.number, 'razorpay-unconfigured');
      const lookup = await fetchRazorpayOrderPayments(order.razorpayOrderId);
      if (lookup.outcome === 'unknown') return keep(order.number, `razorpay-unclear:${lookup.reason}`);
      const live = lookup.payments.filter((p) => LIVE_PAYMENT(p.status));
      if (live.length > 0) return keep(order.number, `razorpay-payment-${live[0].status}`);
    }

    const result = await transitionOrder({
      orderId: order.id,
      to: 'CANCELLED',
      actor: 'system',
      note: 'Released: payment was not completed in time, so the pieces went back on sale.',
      guard,
    });

    if (result.ok) {
      summary.released.push(order.number);
      log.info('order.expired_unpaid', { order: order.number });
    } else {
      // A payment or an admin got there first; the claim refused, nothing changed.
      keep(order.number, `transition-${result.reason}`);
    }
  }

  while (summary.examined < MAX_PER_RUN) {
    const candidates = await prisma.order.findMany({
      where: { status: 'PENDING', ...guard, id: { notIn: seen } },
      select: { id: true, number: true, razorpayOrderId: true },
      orderBy: [{ placedAt: 'asc' }, { id: 'asc' }],
      take: Math.min(BATCH, MAX_PER_RUN - summary.examined),
    });
    if (candidates.length === 0) break;
    summary.examined += candidates.length;
    seen.push(...candidates.map((c) => c.id));
    for (const order of candidates) await releaseIfUnpaid(order);
  }

  return summary;
}
