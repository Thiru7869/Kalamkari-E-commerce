import 'server-only';

import crypto from 'crypto';
import { razorpayEnv } from '@/lib/env';

/**
 * Razorpay integration — wired end to end, but inert without keys.
 *
 * The store can launch on cash on delivery alone and switch payments on later
 * by setting three environment variables. Nothing here fabricates a successful
 * payment: with no keys, the online option is simply not offered.
 */

/**
 * Online payment is offered only when everything it needs is present — the
 * webhook secret included. Without it every webhook is rejected, so a customer
 * who pays and closes the tab is never confirmed: money taken, nothing matched.
 * Better not to offer the option than to offer one that cannot finish.
 */
export function isRazorpayConfigured() {
  return razorpayEnv().configured;
}

/** Names of the variables still needed, for logs and the health surface. Never values. */
export function razorpayMissingVariables(): string[] {
  const env = razorpayEnv();
  return env.configured ? [] : env.missing;
}

function requireRazorpay() {
  const env = razorpayEnv();
  if (!env.configured) {
    throw new Error(`Razorpay is not configured (missing: ${env.missing.join(', ')})`);
  }
  return env.config;
}

type RazorpayOrder = { id: string; amount: number; currency: string; status: string };

/**
 * Creates an order with Razorpay. Called from the server only — the key secret
 * must never reach the browser.
 */
export async function createRazorpayOrder(params: {
  amountInPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  const config = requireRazorpay();
  const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      amount: params.amountInPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Razorpay order creation failed (${response.status}): ${detail}`);
  }

  return response.json() as Promise<RazorpayOrder>;
}

/**
 * Verifies the signature Razorpay returns to the browser after checkout.
 *
 * This is the only thing standing between a real payment and a forged one, so
 * it uses a timing-safe comparison and is always run server-side before an
 * order is marked paid.
 */
/** A payment as Razorpay itself reports it. The amount is in paise. */
export type RazorpayPayment = {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: string;
};

/**
 * Asks Razorpay what a payment actually is.
 *
 * The browser's signature proves that a payment id and an order id belong
 * together. It says nothing about how much was paid or whether the money has
 * been captured, and the browser is the party with a reason to lie about both.
 * So the amount, currency and status are read from Razorpay, not the caller.
 */
export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPayment> {
  const config = requireRazorpay();
  const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');

  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    { headers: { Authorization: `Basic ${auth}` } },
  );
  if (!response.ok) {
    throw new Error(`Razorpay payment lookup failed (${response.status})`);
  }
  return response.json() as Promise<RazorpayPayment>;
}

/**
 * Every payment attempt Razorpay holds against one of its orders.
 *
 * Used before an unpaid order is released: a payment may have been captured
 * (or authorised and about to be) while its webhook is still on the way, and
 * releasing that order would put a piece back on sale that somebody has paid
 * for. Three outcomes, as with refunds: an answer, or `unknown` for anything
 * unclear (network error, timeout, any non-2xx). `unknown` must be treated as
 * "do not release", never as "no payments".
 */
export type OrderPaymentsResult =
  | { outcome: 'answered'; payments: RazorpayPayment[] }
  | { outcome: 'unknown'; reason: string };

export async function fetchRazorpayOrderPayments(razorpayOrderId: string): Promise<OrderPaymentsResult> {
  const config = requireRazorpay();
  const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');
  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}/payments`,
      { headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) return { outcome: 'unknown', reason: `status ${response.status}` };
    const body = (await response.json()) as { items?: RazorpayPayment[] };
    if (!Array.isArray(body.items)) return { outcome: 'unknown', reason: 'unexpected response' };
    return { outcome: 'answered', payments: body.items };
  } catch (error) {
    return { outcome: 'unknown', reason: error instanceof Error ? error.name : 'error' };
  }
}

/** A refund as Razorpay reports it. The amount is in paise. */
export type RazorpayRefund = {
  id: string;
  payment_id?: string;
  amount: number;
  status: string;
  notes?: Record<string, string> | unknown[];
};

/**
 * What asking Razorpay for a refund came to. Three outcomes, because they call
 * for three different things:
 *
 *  - `accepted`: Razorpay holds a refund with an id. It may be pending or
 *    already processed; the status says which.
 *  - `rejected`: Razorpay answered and said no (a 4xx). Nothing moved, so the
 *    attempt may be recorded as failed and the amount freed.
 *  - `unknown`: no usable answer (network error, timeout, 5xx). A refund may or
 *    may not exist. It must NOT be treated as failed, or the same money could be
 *    refunded twice; the idempotency key makes a retry safe.
 */
export type RefundCallResult =
  | { outcome: 'accepted'; refund: RazorpayRefund }
  | { outcome: 'rejected'; reason: string }
  | { outcome: 'unknown'; reason: string };

/**
 * Asks Razorpay to refund part or all of a captured payment.
 *
 * `idempotencyKey` is our own Refund row id. Razorpay returns the original
 * refund for a repeated key rather than creating another, so a retried request
 * after a timeout cannot refund twice. The same id goes in `notes.refundId`,
 * which is how the webhook finds the row even if it arrives before this call
 * returns.
 */
export async function createRazorpayRefund(params: {
  paymentId: string;
  amountInPaise: number;
  idempotencyKey: string;
  orderNumber: string;
}): Promise<RefundCallResult> {
  const config = requireRazorpay();
  const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64');

  let response: Response;
  try {
    response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
          'X-Refund-Idempotency': params.idempotencyKey,
        },
        body: JSON.stringify({
          amount: params.amountInPaise,
          speed: 'normal',
          receipt: params.idempotencyKey,
          notes: { refundId: params.idempotencyKey, orderNumber: params.orderNumber },
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch (error) {
    return { outcome: 'unknown', reason: error instanceof Error ? error.name : 'network error' };
  }

  if (response.ok) {
    try {
      const refund = (await response.json()) as RazorpayRefund;
      if (refund && typeof refund.id === 'string') return { outcome: 'accepted', refund };
    } catch {
      /* fall through */
    }
    return { outcome: 'unknown', reason: 'unreadable response' };
  }

  // A 4xx is a decision, with two exceptions that say "not now" rather than
  // "no": 429 (rate limited) and 408 (the request timed out). Neither says
  // whether a refund exists, and a 429 is cured by waiting — so recording it as
  // a refusal would free the amount and let the same money be asked for again
  // under a new idempotency key. They are `unknown`, held and retryable.
  // Anything else — a 5xx, a gateway error — is not a decision either.
  const transient = response.status === 429 || response.status === 408;
  if (response.status >= 400 && response.status < 500 && !transient) {
    let reason = `Razorpay refused the refund (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: { description?: string } };
      if (body.error?.description) reason = body.error.description.slice(0, 300);
    } catch {
      /* keep the generic reason */
    }
    return { outcome: 'rejected', reason };
  }
  return {
    outcome: 'unknown',
    reason: transient ? `Razorpay asked us to slow down (${response.status})` : `Razorpay answered ${response.status}`,
  };
}

export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.signature, 'utf8');
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies a Razorpay webhook payload against the shared webhook secret.
 * Separate from the checkout signature above — different secret, different
 * message format.
 */
export function verifyRazorpayWebhook(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}
