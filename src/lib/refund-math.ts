/**
 * Refund arithmetic. Integer paise throughout; nothing here divides.
 *
 * Free of `server-only` and of any database import so it can be unit-tested and
 * so the admin refund panel (a client component) can use the same figures the
 * server enforces.
 */

export type RefundRow = { amount: number; status: string };

/** Payment states in which the customer's money is held and could be returned. */
const MONEY_HELD = ['PAID', 'REFUND_PENDING', 'LATE_PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];

/**
 * How much the customer has paid, in paise.
 *
 * An online order has paid its total once the payment is recorded. A cash order
 * has paid nothing until the courier hands the cash over, which the store
 * records by marking the order DELIVERED. Anything else — a pending or failed
 * online payment, an undelivered cash order — has paid nothing, and nothing can
 * be refunded against it.
 */
export function paidAmount(order: {
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
}): number {
  if (MONEY_HELD.includes(order.paymentStatus)) return order.total;
  if (order.paymentMethod === 'COD' && order.status === 'DELIVERED') return order.total;
  return 0;
}

export type RefundSummary = {
  paid: number;
  /** Money confirmed as gone back: PROCESSED and MANUAL. */
  refunded: number;
  /** Asked for and not yet confirmed. Reserved: it cannot be refunded twice. */
  pending: number;
  /** What may still be refunded. Never negative. */
  remaining: number;
};

export function summariseRefunds(paid: number, refunds: readonly RefundRow[]): RefundSummary {
  let refunded = 0;
  let pending = 0;
  for (const refund of refunds) {
    if (refund.status === 'PROCESSED' || refund.status === 'MANUAL') refunded += refund.amount;
    else if (refund.status === 'PENDING') pending += refund.amount;
    // FAILED counts for nothing: the money never moved.
  }
  return { paid, refunded, pending, remaining: Math.max(0, paid - refunded - pending) };
}

/**
 * The payment status an order should carry once `refunded` paise has gone back,
 * or `null` when there is nothing to say (no money has been returned yet).
 *
 * REFUNDED only when everything paid is back. Anything less is
 * PARTIALLY_REFUNDED: the status must never claim more than moved.
 */
export function paymentStatusAfterRefund(
  paid: number,
  refunded: number,
): 'REFUNDED' | 'PARTIALLY_REFUNDED' | null {
  if (paid <= 0 || refunded <= 0) return null;
  return refunded >= paid ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
}

export type AmountCheck = { ok: true; amount: number } | { ok: false; error: string };

/** Validates a refund amount, already in paise, against what remains. */
export function checkRefundAmount(amount: number, summary: RefundSummary): AmountCheck {
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, error: 'The refund amount must be a whole number of paise greater than zero.' };
  }
  if (summary.paid <= 0) {
    return { ok: false, error: 'Nothing has been paid on this order, so there is nothing to refund.' };
  }
  if (amount > summary.remaining) {
    return {
      ok: false,
      error:
        summary.remaining === 0
          ? 'This order has already been refunded in full, or the rest is already being refunded.'
          : 'That is more than can still be refunded on this order.',
    };
  }
  return { ok: true, amount };
}

/**
 * The one place a refund amount typed in rupees becomes paise.
 *
 * Accepts up to two decimals (a refund may be the total less ₹150.50 of
 * postage) and parses the digits as text — no multiplication of a float, so
 * "1999.99" cannot become 199998.99999. Returns `null` for anything else:
 * negative, zero, more than two decimals, letters, or an absurd size.
 */
export function refundRupeesToPaise(input: string | number | null | undefined): number | null {
  const text = String(input ?? '').trim().replace(/,/g, '');
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || 0);
  return paise > 0 ? paise : null;
}
