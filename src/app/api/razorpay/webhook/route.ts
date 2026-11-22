import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyRazorpayWebhook } from '@/lib/payments';
import { confirmOrderPaid, recordPaymentFailure } from '@/lib/order-payment';
import { applyRefundEvent } from '@/lib/refunds';
import { razorpayEnv } from '@/lib/env';
import { log } from '@/lib/log';

/**
 * Razorpay webhook.
 *
 * This is the authoritative record of a payment. The browser callback in
 * ../route.ts is a convenience — it makes the confirmation page appear
 * immediately — but it only fires if the customer's tab survives long enough
 * to send it. This does not depend on the customer at all.
 *
 * Four properties matter here:
 *
 *  1. **The raw body is verified before it is parsed.** The signature covers
 *     the exact bytes Razorpay sent; re-serialising a parsed object produces
 *     different bytes and a signature that never matches. So the body is read
 *     as text, checked, and only then turned into JSON.
 *  2. **Every delivery is written down before it is acted on**, keyed by
 *     Razorpay's event id with a unique constraint. A redelivery cannot insert
 *     a second row, so it cannot be processed as if it were new. A delivery
 *     that failed halfway has no `processedAt` and *is* processed again —
 *     Razorpay retries precisely so that happens.
 *  3. **Handling is idempotent anyway.** The event log stops replays; the
 *     conditional claim in `confirmOrderPaid` is what makes the handler safe
 *     if two deliveries race past it. Two layers, deliberately.
 *  4. **Anything understood returns 200.** A non-2xx makes Razorpay retry, and
 *     retrying an event this store has no handler for accomplishes nothing but
 *     noise. Only a genuinely failed attempt to record a real payment is worth
 *     a 500, because that one *should* be retried.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The subset of the payload this store acts on. */
type RazorpayWebhookBody = {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        error_description?: string;
        error_reason?: string;
        notes?: Record<string, string>;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
        notes?: Record<string, string> | unknown[];
      };
    };
  };
};

/**
 * Razorpay's own id for this delivery. When a request carries none — which
 * Razorpay's documentation says it always does — the digest of the body stands
 * in, so identical redeliveries still collapse into one row.
 */
function eventIdOf(request: Request, raw: string): string {
  const header = request.headers.get('x-razorpay-event-id')?.trim();
  if (header) return header.slice(0, 128);
  return `body:${createHash('sha256').update(raw).digest('hex')}`;
}

export async function POST(request: Request) {
  // Checked first, and loudly. Without a secret nothing can be verified, so
  // every delivery would be refused — and the shop would still be taking
  // payments. The site stops offering online payment in this state
  // (`isRazorpayConfigured`); this makes the reason visible in the logs.
  const env = razorpayEnv();
  if (!env.configured && env.missing.includes('RAZORPAY_WEBHOOK_SECRET')) {
    log.error('webhook.not_configured', { reason: 'RAZORPAY_WEBHOOK_SECRET is not set; refusing delivery' });
    return NextResponse.json({ error: 'Webhook is not configured.' }, { status: 503 });
  }

  const signature = request.headers.get('x-razorpay-signature');
  if (!signature) {
    log.warn('webhook.missing_signature');
    return NextResponse.json({ error: 'Missing signature.' }, { status: 400 });
  }

  // Read as text. See note 1 above — this must be the bytes as sent.
  const raw = await request.text();

  if (!verifyRazorpayWebhook(raw, signature)) {
    // Covers a forged payload; it should not be told which part was wrong. Logged
    // at error level so an alert on level=error catches a wrong secret in production.
    log.error('webhook.signature_invalid');
    return NextResponse.json({ error: 'Signature could not be verified.' }, { status: 401 });
  }

  let body: RazorpayWebhookBody;
  try {
    body = JSON.parse(raw) as RazorpayWebhookBody;
  } catch {
    log.warn('webhook.invalid_json');
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const event = body.event;
  const eventId = eventIdOf(request, raw);

  /* Write the delivery down before acting on it. */
  let logId: string;
  try {
    const row = await prisma.webhookEvent.create({
      data: { provider: 'razorpay', eventId, type: event ?? 'unknown' },
      select: { id: true },
    });
    logId = row.id;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      log.error('webhook.record_failed', { event, eventId, error });
      return NextResponse.json({ error: 'Could not record event.' }, { status: 500 });
    }

    // Seen before.
    const previous = await prisma.webhookEvent.findUnique({
      where: { provider_eventId: { provider: 'razorpay', eventId } },
      select: { id: true, processedAt: true },
    });
    if (previous?.processedAt) {
      log.info('webhook.duplicate', { event, eventId });
      return NextResponse.json({ received: true, duplicate: true });
    }
    // It arrived but never finished — process it again.
    if (!previous) return NextResponse.json({ error: 'Could not record event.' }, { status: 500 });
    await prisma.webhookEvent.update({
      where: { id: previous.id },
      data: { attempts: { increment: 1 } },
    });
    logId = previous.id;
  }

  try {
    log.info('webhook.received', { event, eventId });
    const response = await handle(body);
    await prisma.webhookEvent.update({
      where: { id: logId },
      data: { processedAt: new Date(), lastError: null },
    });
    log.info('webhook.processed', { event, eventId, status: response.status });
    return response;
  } catch (error) {
    // A database failure while recording a real payment is exactly the case
    // that should be retried, so this is the one path that returns 5xx. The
    // row keeps no `processedAt`, so the retry is processed rather than skipped.
    log.error('webhook.handler_failed', { event, eventId, error });
    await prisma.webhookEvent
      .update({
        where: { id: logId },
        data: { lastError: (error instanceof Error ? error.message : 'unknown').slice(0, 300) },
      })
      .catch(() => undefined);
    return NextResponse.json({ error: 'Could not record event.' }, { status: 500 });
  }
}

async function handle(body: RazorpayWebhookBody): Promise<NextResponse> {
  const event = body.event;
  const payment = body.payload?.payment?.entity;

  // Refund events carry a refund entity, and may carry no payment order id at
  // all, so they are read before the payment check below.
  if (event === 'refund.processed' || event === 'refund.failed' || event === 'refund.created') {
    const refund = body.payload?.refund?.entity;
    if (!refund?.id || typeof refund.amount !== 'number') {
      return NextResponse.json({ received: true, handled: false });
    }
    const outcome = await applyRefundEvent({
      event,
      refund: {
        id: refund.id,
        payment_id: refund.payment_id ?? payment?.id,
        amount: refund.amount,
        status: refund.status ?? '',
        notes: refund.notes,
      },
    });
    return NextResponse.json({ received: true, handled: outcome === 'applied' });
  }

  // Acknowledged and ignored: events this store does not act on.
  if (!event || !payment?.order_id) {
    return NextResponse.json({ received: true, handled: false });
  }

  if (event === 'payment.captured' || event === 'order.paid') {
    // The order number is carried in the notes set at creation time. It is
    // cross-checked against razorpayOrderId inside confirmOrderPaid, so a
    // forged note cannot redirect a payment onto another order.
    const orderNumber = payment.notes?.orderNumber;
    if (!orderNumber) {
      log.error('webhook.no_order_number', { razorpayOrderId: payment.order_id });
      return NextResponse.json({ received: true, handled: false });
    }

    // Money is only money once it is captured.
    if (payment.status !== undefined && payment.status !== 'captured') {
      return NextResponse.json({ received: true, handled: false });
    }

    // Amount and currency come from the signed payload. A payload without them
    // cannot be checked, and an unchecked payment is not confirmed.
    const result = await confirmOrderPaid({
      orderNumber,
      razorpayOrderId: payment.order_id,
      razorpayPaymentId: payment.id ?? '',
      amount: typeof payment.amount === 'number' ? payment.amount : -1,
      currency: payment.currency ?? '',
      source: 'webhook',
    });

    if (
      result.outcome === 'not-found' ||
      result.outcome === 'mismatched-order' ||
      result.outcome === 'amount-mismatch'
    ) {
      // Not retryable — retrying will not make the order appear or match. It
      // is logged for a person: money was taken that this store did not apply.
      log.error('webhook.payment_unmatched', {
        outcome: result.outcome,
        orderNumber,
        razorpayOrderId: payment.order_id,
      });
      return NextResponse.json({ received: true, handled: false });
    }

    return NextResponse.json({ received: true, handled: true, outcome: result.outcome });
  }

  if (event === 'payment.failed') {
    await recordPaymentFailure({
      razorpayOrderId: payment.order_id,
      reason: payment.error_description ?? payment.error_reason ?? 'declined',
    });
    return NextResponse.json({ received: true, handled: true });
  }

  return NextResponse.json({ received: true, handled: false });
}
