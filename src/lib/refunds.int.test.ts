import { createHmac, randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeOrder, makeProduct, makeUser, orderOf, stockOf } from '@/test/fixtures';
import { POST as webhookRoute } from '@/app/api/razorpay/webhook/route';
import {
  moveReturnAction,
  recordManualRefundAction,
  retryRefundAction,
  startRefund,
} from '@/app/actions/admin-refunds';
import { confirmOrderPaid } from '@/lib/order-payment';
import { transitionOrder } from '@/lib/order-state';
import { markRefundProcessed } from '@/lib/refunds';

/**
 * Refunds against a real database. Razorpay's HTTP API is the only thing faked,
 * because it is the only thing that is not ours. The webhook is driven through
 * the real route with a correctly signed raw body.
 */

const KEY_SECRET = 'rzp-key-secret-for-tests';
const HOOK_SECRET = 'rzp-webhook-secret-for-tests';
const tag = () => randomBytes(4).toString('hex');

/* ------------------------------ fake Razorpay ----------------------------- */

type Mode = 'pending' | 'processed' | 'reject' | 'throw' | 'server-error' | 'rate-limited';
let mode: Mode = 'pending';
let calls: { paymentId: string; key: string | null; body: Record<string, unknown> }[] = [];
let issued = new Map<string, { id: string; status: string; amount: number; notes: unknown }>();
let seq = 0;

function installFakeRazorpay() {
  mode = 'pending';
  calls = [];
  issued = new Map();
  seq = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const match = /\/v1\/payments\/([^/]+)\/refund$/.exec(String(input));
      if (!match || init?.method !== 'POST') return new Response('not found', { status: 404 });

      const headers = init.headers as Record<string, string>;
      const key = headers['X-Refund-Idempotency'] ?? null;
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      calls.push({ paymentId: match[1], key, body });

      if (mode === 'throw') throw new Error('socket hang up');
      if (mode === 'server-error') return new Response('bad gateway', { status: 502 });
      if (mode === 'rate-limited') return Response.json({ error: { description: 'Too many requests' } }, { status: 429 });
      if (mode === 'reject') {
        return Response.json({ error: { description: 'The payment has already been fully refunded.' } }, { status: 400 });
      }
      // Razorpay returns the original refund for a repeated idempotency key.
      if (key && issued.has(key)) return Response.json(issued.get(key));
      seq += 1;
      const refund = {
        id: `rfnd_${tag()}${seq}`,
        amount: body.amount as number,
        status: mode,
        payment_id: match[1],
        notes: body.notes,
      };
      if (key) issued.set(key, refund);
      return Response.json(refund);
    }),
  );
}

/* --------------------------------- helpers -------------------------------- */

function configureRazorpay() {
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_keyid');
  vi.stubEnv('RAZORPAY_KEY_SECRET', KEY_SECRET);
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', HOOK_SECRET);
}

async function asAdmin() {
  const admin = await makeUser('ADMIN');
  testState.session = { user: { id: admin.id, role: 'ADMIN' } };
  return admin;
}

/** An online order that has been paid through Razorpay. */
async function paidOrder(over: { total?: number; lines?: { productId: string; quantity: number }[]; status?: string } = {}) {
  const order = await makeOrder({
    status: over.status ?? 'CONFIRMED',
    paymentStatus: 'PAID',
    paymentMethod: 'RAZORPAY',
    razorpayOrderId: `order_${tag()}`,
    total: over.total ?? 500_000,
    lines: over.lines,
  });
  return prisma.order.update({ where: { id: order.id }, data: { razorpayPaymentId: `pay_${tag()}` } });
}

function webhook(event: string, refund: Record<string, unknown>, eventId = `evt_${tag()}`) {
  const raw = JSON.stringify({ event, payload: { refund: { entity: refund } } });
  return webhookRoute(
    new Request('http://localhost/api/razorpay/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': createHmac('sha256', HOOK_SECRET).update(raw).digest('hex'),
        'x-razorpay-event-id': eventId,
      },
      body: raw,
    }),
  );
}

const mailTo = (order: { email: string }, pattern: RegExp) =>
  testState.sent.filter((m) => m.to === order.email && pattern.test(m.subject));
const storeMail = (pattern: RegExp) => testState.sent.filter((m) => m.to === 'store@example.test' && pattern.test(m.subject));
const refundsOf = (orderId: string) => prisma.refund.findMany({ where: { orderId }, orderBy: { createdAt: 'asc' } });

beforeEach(() => {
  configureRazorpay();
  installFakeRazorpay();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/* -------------------------------------------------------------------------- */

describe('who may refund', () => {
  it('refuses anonymous and customer callers on every refund action, and touches nothing', async () => {
    const order = await paidOrder();
    const other = await paidOrder();
    const row = await prisma.refund.create({
      data: { orderId: other.id, amount: 100, status: 'PENDING', reason: 'x' },
    });

    for (const login of [() => (testState.session = null), async () => {
      const u = await makeUser('CUSTOMER');
      testState.session = { user: { id: u.id, role: 'CUSTOMER' } };
    }]) {
      await login();
      expect(await startRefund({ orderNumber: order.number, amount: '100', reason: 'test refund' })).toEqual({
        ok: false,
        error: 'Not authorised.',
      });
      expect(
        await recordManualRefundAction({ orderNumber: order.number, amount: '100', reason: 'test refund', reference: 'UTR123' }),
      ).toEqual({ ok: false, error: 'Not authorised.' });
      expect(await retryRefundAction(other.number, row.id)).toEqual({ ok: false, error: 'Not authorised.' });
      expect(await moveReturnAction({ returnId: 'x', to: 'APPROVED' })).toEqual({ ok: false, error: 'Not authorised.' });
    }

    expect(await refundsOf(order.id)).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });
});

describe('refunding through Razorpay', () => {
  it('starts a pending refund with the row id as idempotency key, and says nothing has moved yet', async () => {
    const order = await paidOrder();
    await asAdmin();

    const result = await startRefund({ orderNumber: order.number, amount: '5000', reason: 'Damaged in transit' });
    expect(result).toMatchObject({ ok: true });

    const [row] = await refundsOf(order.id);
    expect(row).toMatchObject({ amount: 500_000, status: 'PENDING', reason: 'Damaged in transit' });
    expect(row.razorpayRefundId).toMatch(/^rfnd_/);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ paymentId: order.razorpayPaymentId, key: row.id });
    expect(calls[0].body).toMatchObject({ amount: 500_000, notes: { refundId: row.id } });

    // Asked for, not done: the order must not claim a refund.
    expect((await orderOf(order.id)).paymentStatus).toBe('PAID');
    expect(mailTo(order, /Refund started/)).toHaveLength(1);
    expect(mailTo(order, /Refund sent/)).toHaveLength(0);
  });

  it('writes REFUNDED only when Razorpay confirms, and the receipt goes out once however often it is told', async () => {
    const order = await paidOrder();
    await asAdmin();
    await startRefund({ orderNumber: order.number, amount: '5000', reason: 'Return accepted' });
    const [row] = await refundsOf(order.id);

    // Different event ids on purpose: this exercises the claim, not the event log.
    for (let i = 0; i < 4; i++) {
      const response = await webhook('refund.processed', {
        id: row.razorpayRefundId,
        payment_id: order.razorpayPaymentId,
        amount: 500_000,
        status: 'processed',
      });
      expect(response.status).toBe(200);
    }

    expect((await refundsOf(order.id))[0].status).toBe('PROCESSED');
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
    expect(mailTo(order, /Refund sent/)).toHaveLength(1);
    expect(
      await prisma.orderEvent.count({ where: { orderId: order.id, message: { contains: 'confirmed by the payment provider' } } }),
    ).toBe(1);
  });

  it('answers a redelivered webhook event as a duplicate', async () => {
    const order = await paidOrder();
    await asAdmin();
    await startRefund({ orderNumber: order.number, amount: '5000', reason: 'Return accepted' });
    const [row] = await refundsOf(order.id);
    const entity = { id: row.razorpayRefundId, payment_id: order.razorpayPaymentId, amount: 500_000, status: 'processed' };

    expect((await (await webhook('refund.processed', entity, 'evt_same')).json()).duplicate).toBeUndefined();
    expect((await (await webhook('refund.processed', entity, 'evt_same')).json()).duplicate).toBe(true);
    expect(mailTo(order, /Refund sent/)).toHaveLength(1);
  });

  it('records a partial refund as PARTIALLY_REFUNDED, then REFUNDED once the rest has gone back', async () => {
    const order = await paidOrder();
    await asAdmin();
    mode = 'processed';

    await startRefund({ orderNumber: order.number, amount: '2000', reason: 'Postage kept back' });
    expect((await orderOf(order.id)).paymentStatus).toBe('PARTIALLY_REFUNDED');

    await startRefund({ orderNumber: order.number, amount: '3000', reason: 'Balance' });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
    expect((await refundsOf(order.id)).map((r) => r.status)).toEqual(['PROCESSED', 'PROCESSED']);
    expect(mailTo(order, /Refund sent/)).toHaveLength(2);
    // Processed in the same response: one email per refund, not two.
    expect(mailTo(order, /Refund started/)).toHaveLength(0);
  });

  it('refuses more than was paid, and counts a pending refund as already taken', async () => {
    const order = await paidOrder();
    await asAdmin();

    expect(await startRefund({ orderNumber: order.number, amount: '5000.01', reason: 'too much' })).toMatchObject({ ok: false });
    expect(await refundsOf(order.id)).toHaveLength(0);
    expect(calls).toHaveLength(0);

    await startRefund({ orderNumber: order.number, amount: '4000', reason: 'first' }); // pending
    const second = await startRefund({ orderNumber: order.number, amount: '1000.01', reason: 'second' });
    expect(second).toMatchObject({ ok: false });
    expect(await refundsOf(order.id)).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it('two simultaneous clicks refund the money once', async () => {
    const order = await paidOrder();
    await asAdmin();

    const results = await Promise.all([
      startRefund({ orderNumber: order.number, amount: '5000', reason: 'click' }),
      startRefund({ orderNumber: order.number, amount: '5000', reason: 'click' }),
      startRefund({ orderNumber: order.number, amount: '5000', reason: 'click' }),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await refundsOf(order.id)).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it('frees the amount when Razorpay refuses, tells nobody they were refunded, and allows another attempt', async () => {
    const order = await paidOrder();
    await asAdmin();
    mode = 'reject';

    const refused = await startRefund({ orderNumber: order.number, amount: '5000', reason: 'try' });
    expect(refused).toMatchObject({ ok: false });
    const [row] = await refundsOf(order.id);
    expect(row).toMatchObject({ status: 'FAILED' });
    expect(row.failureReason).toContain('already been fully refunded');
    expect((await orderOf(order.id)).paymentStatus).toBe('PAID');
    expect(testState.sent.filter((m) => m.to === order.email)).toHaveLength(0);

    mode = 'processed';
    expect(await startRefund({ orderNumber: order.number, amount: '5000', reason: 'again' })).toMatchObject({ ok: true });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
  });

  it.each(['throw', 'server-error', 'rate-limited'] as const)(
    'a %s leaves the refund pending and the amount held, never failed; a retry reuses the same key',
    async (failure) => {
      const order = await paidOrder();
      await asAdmin();
      mode = failure;

      const unclear = await startRefund({ orderNumber: order.number, amount: '5000', reason: 'timeout case' });
      expect(unclear).toMatchObject({ ok: false });
      const [row] = await refundsOf(order.id);
      expect(row).toMatchObject({ status: 'PENDING', razorpayRefundId: null });

      // The money is held: it cannot be refunded a second time under a new row.
      expect(await startRefund({ orderNumber: order.number, amount: '5000', reason: 'impatient' })).toMatchObject({ ok: false });
      expect(await refundsOf(order.id)).toHaveLength(1);

      mode = 'pending';
      expect(await retryRefundAction(order.number, row.id)).toMatchObject({ ok: true });
      expect(calls.map((c) => c.key)).toEqual([row.id, row.id]);
      expect((await refundsOf(order.id))[0].razorpayRefundId).toMatch(/^rfnd_/);

      // And a settled one cannot be sent again.
      expect(await retryRefundAction(order.number, row.id)).toMatchObject({ ok: false });
      expect(calls).toHaveLength(2);
    },
  );

  it('recovers from an unclear outcome when the webhook finds the row by the id in its notes', async () => {
    const order = await paidOrder();
    await asAdmin();
    mode = 'throw';
    await startRefund({ orderNumber: order.number, amount: '5000', reason: 'webhook first' });
    const [row] = await refundsOf(order.id);

    const response = await webhook('refund.processed', {
      id: 'rfnd_from_webhook',
      payment_id: order.razorpayPaymentId,
      amount: 500_000,
      status: 'processed',
      notes: { refundId: row.id },
    });
    expect(response.status).toBe(200);

    const after = await refundsOf(order.id);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ status: 'PROCESSED', razorpayRefundId: 'rfnd_from_webhook' });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
  });

  it('on refund.failed marks the row failed, alerts the store, and does not tell the customer', async () => {
    const order = await paidOrder();
    await asAdmin();
    await startRefund({ orderNumber: order.number, amount: '5000', reason: 'will fail' });
    const [row] = await refundsOf(order.id);
    testState.sent.length = 0;

    for (let i = 0; i < 2; i++) {
      await webhook('refund.failed', { id: row.razorpayRefundId, payment_id: order.razorpayPaymentId, amount: 500_000, status: 'failed' });
    }

    expect((await refundsOf(order.id))[0].status).toBe('FAILED');
    expect((await orderOf(order.id)).paymentStatus).toBe('PAID');
    expect(storeMail(/Refund failed/)).toHaveLength(1);
    expect(testState.sent.filter((m) => m.to === order.email)).toHaveLength(0);
  });

  it('records a refund made by hand in the Razorpay dashboard, once', async () => {
    const order = await paidOrder();
    const entity = { id: 'rfnd_dashboard1', payment_id: order.razorpayPaymentId, amount: 500_000, status: 'processed' };

    await webhook('refund.processed', entity);
    await webhook('refund.processed', entity);

    const rows = await refundsOf(order.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'PROCESSED', razorpayRefundId: 'rfnd_dashboard1', initiatedBy: null });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
  });

  it('ignores a refund event for a payment this store never took', async () => {
    const response = await webhook('refund.processed', { id: 'rfnd_x', payment_id: 'pay_unknown', amount: 100, status: 'processed' });
    expect(response.status).toBe(200);
    expect(await prisma.refund.count({ where: { razorpayRefundId: 'rfnd_x' } })).toBe(0);
  });

  it('rejects a webhook with a bad signature without touching a refund', async () => {
    const order = await paidOrder();
    await asAdmin();
    await startRefund({ orderNumber: order.number, amount: '5000', reason: 'sig' });
    const [row] = await refundsOf(order.id);
    const raw = JSON.stringify({
      event: 'refund.processed',
      payload: { refund: { entity: { id: row.razorpayRefundId, amount: 500_000, status: 'processed' } } },
    });
    const response = await webhookRoute(
      new Request('http://localhost/api/razorpay/webhook', {
        method: 'POST',
        headers: { 'x-razorpay-signature': 'deadbeef'.repeat(8), 'x-razorpay-event-id': 'evt_bad' },
        body: raw,
      }),
    );
    expect(response.status).toBe(401);
    expect((await refundsOf(order.id))[0].status).toBe('PENDING');
  });

  it('will not refund an order whose payment did not go through Razorpay, or was never made', async () => {
    await asAdmin();
    const cod = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    expect(await startRefund({ orderNumber: cod.number, amount: '100', reason: 'cod' })).toMatchObject({ ok: false });

    const unpaid = await makeOrder({ status: 'PENDING', paymentMethod: 'RAZORPAY', razorpayOrderId: `order_${tag()}` });
    expect(await startRefund({ orderNumber: unpaid.number, amount: '100', reason: 'unpaid' })).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);
  });

  it('refuses when Razorpay is not configured, without creating a row', async () => {
    const order = await paidOrder();
    await asAdmin();
    vi.stubEnv('RAZORPAY_KEY_ID', '');
    expect(await startRefund({ orderNumber: order.number, amount: '100', reason: 'no keys' })).toMatchObject({ ok: false });
    expect(await refundsOf(order.id)).toHaveLength(0);
  });

  it('rejects a malformed amount before anything is written', async () => {
    const order = await paidOrder();
    await asAdmin();
    for (const amount of ['0', '-5', '12.345', 'abc', '', '1e3']) {
      expect(await startRefund({ orderNumber: order.number, amount, reason: 'bad amount' })).toMatchObject({ ok: false });
    }
    expect(await refundsOf(order.id)).toHaveLength(0);
  });

  it('refuses a retry that names another order’s refund', async () => {
    const mine = await paidOrder();
    const theirs = await paidOrder();
    await asAdmin();
    mode = 'throw';
    await startRefund({ orderNumber: theirs.number, amount: '100', reason: 'theirs' });
    const [row] = await refundsOf(theirs.id);
    mode = 'pending';
    const callsBefore = calls.length;

    expect(await retryRefundAction(mine.number, row.id)).toMatchObject({ ok: false });
    expect(calls).toHaveLength(callsBefore);
  });
});

describe('refunds recorded by hand', () => {
  it('records a cash-on-delivery refund once the order is delivered, with its reference, and tells the customer once', async () => {
    const order = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD', total: 300_000 });
    await asAdmin();

    expect(
      await recordManualRefundAction({ orderNumber: order.number, amount: '1000', reason: 'Partial', reference: 'UTR98765' }),
    ).toMatchObject({ ok: true });
    expect((await orderOf(order.id)).paymentStatus).toBe('PARTIALLY_REFUNDED');

    await recordManualRefundAction({ orderNumber: order.number, amount: '2000', reason: 'Balance', reference: 'UTR98766' });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');

    const rows = await refundsOf(order.id);
    expect(rows.map((r) => [r.status, r.reference])).toEqual([
      ['MANUAL', 'UTR98765'],
      ['MANUAL', 'UTR98766'],
    ]);
    expect(mailTo(order, /Refund sent/)).toHaveLength(2);
    expect(calls).toHaveLength(0);
  });

  it('needs a reference, and the database insists on one too', async () => {
    const order = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD' });
    await asAdmin();

    expect(
      await recordManualRefundAction({ orderNumber: order.number, amount: '100', reason: 'No ref', reference: '  ' }),
    ).toMatchObject({ ok: false });
    await expect(
      prisma.refund.create({ data: { orderId: order.id, amount: 100, status: 'MANUAL', reason: 'x' } }),
    ).rejects.toThrow();
    expect(await refundsOf(order.id)).toHaveLength(0);
  });

  it('will not record money on a cash order that has not been delivered, so nothing was collected', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    await asAdmin();
    expect(
      await recordManualRefundAction({ orderNumber: order.number, amount: '100', reason: 'early', reference: 'UTR1' }),
    ).toMatchObject({ ok: false });
  });

  it('the database refuses a non-positive amount and an unknown status', async () => {
    const order = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD' });
    await expect(prisma.refund.create({ data: { orderId: order.id, amount: 0, reason: 'x' } })).rejects.toThrow();
    await expect(prisma.refund.create({ data: { orderId: order.id, amount: 10, status: 'DONE', reason: 'x' } })).rejects.toThrow();
  });
});

describe('cancellation, late payment and refund', () => {
  it('a paid order that is cancelled owes a refund, gets one, and ends REFUNDED with its stock back once', async () => {
    const piece = await makeProduct({ stock: 1 });
    const order = await paidOrder({ lines: [{ productId: piece.id, quantity: 1 }] });
    await prisma.product.update({ where: { id: piece.id }, data: { stock: 0 } });

    const cancelled = await transitionOrder({ orderId: order.id, to: 'CANCELLED', actor: 'admin' });
    expect(cancelled).toMatchObject({ ok: true, refundPending: true });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUND_PENDING');
    expect(await stockOf(piece.id)).toBe(1);

    await asAdmin();
    mode = 'processed';
    expect(await startRefund({ orderNumber: order.number, amount: '5000', reason: 'Cancelled' })).toMatchObject({ ok: true });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('a payment that lands after the order was cancelled is flagged, alerts the store once, and can then be refunded', async () => {
    const order = await makeOrder({
      status: 'PENDING',
      paymentMethod: 'RAZORPAY',
      razorpayOrderId: `order_${tag()}`,
      total: 500_000,
    });
    await transitionOrder({ orderId: order.id, to: 'CANCELLED', actor: 'customer' });

    const outcome = await confirmOrderPaid({
      orderNumber: order.number,
      razorpayOrderId: order.razorpayOrderId!,
      razorpayPaymentId: `pay_${tag()}`,
      amount: 500_000,
      currency: 'INR',
      source: 'webhook',
    });
    expect(outcome).toEqual({ outcome: 'late-payment' });
    const flagged = await orderOf(order.id);
    expect(flagged).toMatchObject({ status: 'CANCELLED', paymentStatus: 'LATE_PAID' });
    expect(storeMail(/Refund needed/)).toHaveLength(1);

    await asAdmin();
    mode = 'processed';
    expect(await startRefund({ orderNumber: order.number, amount: '5000', reason: 'Late payment' })).toMatchObject({ ok: true });
    expect((await orderOf(order.id)).paymentStatus).toBe('REFUNDED');
  });

  it('a part-refunded order cannot be re-confirmed by a replayed payment', async () => {
    const order = await paidOrder();
    await asAdmin();
    mode = 'processed';
    await startRefund({ orderNumber: order.number, amount: '1000', reason: 'partial' });

    const outcome = await confirmOrderPaid({
      orderNumber: order.number,
      razorpayOrderId: order.razorpayOrderId!,
      razorpayPaymentId: order.razorpayPaymentId!,
      amount: 500_000,
      currency: 'INR',
      source: 'webhook',
    });
    expect(outcome.outcome).toBe('already-paid');
    expect((await orderOf(order.id)).paymentStatus).toBe('PARTIALLY_REFUNDED');
  });

  it('markRefundProcessed is a no-op the second time', async () => {
    const order = await paidOrder();
    const row = await prisma.refund.create({ data: { orderId: order.id, amount: 500_000, reason: 'x' } });
    expect(await markRefundProcessed(row.id)).toBe(true);
    expect(await markRefundProcessed(row.id)).toBe(false);
    expect(mailTo(order, /Refund sent/)).toHaveLength(1);
  });
});
