import { afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { expireUnpaidOrders } from '@/lib/order-expiry';
import { confirmOrderPaid } from '@/lib/order-payment';
import { GET as cron } from '@/app/api/cron/expire-orders/route';
import { makeOrder, makeProduct, orderOf, stockOf } from '@/test/fixtures';

/**
 * P1-2: an online order took its pieces off sale at checkout and nothing put
 * them back if payment never came. Every Razorpay call here is a stub; no real
 * payment API is reached and no payment is simulated as successful.
 */

const LATER = () => new Date(Date.now() + 2 * 60 * 60_000);
const CRON = 'a-long-random-cron-secret-0123456789abcdef';

function razorpayConfigured() {
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_key');
  vi.stubEnv('RAZORPAY_KEY_SECRET', 'rzp_test_secret');
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'rzp_test_hook');
}

/** Razorpay's `GET /v1/orders/:id/payments`, answering with the given statuses, or failing. */
function razorpayPayments(answer: string[] | 'network' | 500) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(String(url));
    if (answer === 'network') throw new TypeError('fetch failed');
    if (answer === 500) return new Response('{}', { status: 500 });
    return Response.json({
      items: answer.map((status, i) => ({ id: `pay_${i}`, order_id: 'order_x', amount: 1, currency: 'INR', status })),
    });
  });
  return calls;
}

async function heldOrder(over: Parameters<typeof makeOrder>[0] = {}) {
  const product = await makeProduct({ stock: 0 });
  const order = await makeOrder({ lines: [{ productId: product.id, quantity: 1 }], ...over });
  return { product, order };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('expireUnpaidOrders (P1-2)', () => {
  it('releases an unpaid online order with no Razorpay order, and restocks it', async () => {
    const { product, order } = await heldOrder();
    const summary = await expireUnpaidOrders({ now: LATER() });
    expect(summary.released).toContain(order.number);
    expect((await orderOf(order.id)).status).toBe('CANCELLED');
    expect(await stockOf(product.id)).toBe(1);
    const events = await prisma.orderEvent.findMany({ where: { orderId: order.id, status: 'CANCELLED' } });
    expect(events).toHaveLength(1);
  });

  it('leaves an order younger than the hold alone', async () => {
    const { product, order } = await heldOrder();
    await expireUnpaidOrders({ now: new Date() });
    expect((await orderOf(order.id)).status).toBe('PENDING');
    expect(await stockOf(product.id)).toBe(0);
  });

  it('releases when every Razorpay payment attempt failed', async () => {
    razorpayConfigured();
    const calls = razorpayPayments(['failed', 'failed']);
    const { product, order } = await heldOrder({ razorpayOrderId: 'order_x', paymentStatus: 'FAILED' });
    const summary = await expireUnpaidOrders({ now: LATER() });
    expect(calls.some((c) => c.endsWith('/v1/orders/order_x/payments'))).toBe(true);
    expect(summary.released).toContain(order.number);
    expect(await stockOf(product.id)).toBe(1);
  });

  it.each(['captured', 'authorized', 'created', 'refunded'])(
    'keeps the order when Razorpay holds a %s payment whose webhook has not arrived',
    async (status) => {
      razorpayConfigured();
      razorpayPayments(['failed', status]);
      const { product, order } = await heldOrder({ razorpayOrderId: 'order_x' });
      const summary = await expireUnpaidOrders({ now: LATER() });
      expect(summary.released).not.toContain(order.number);
      expect((await orderOf(order.id)).status).toBe('PENDING');
      expect(await stockOf(product.id)).toBe(0);
    },
  );

  it.each([
    ['a network error', 'network' as const],
    ['a 5xx', 500 as const],
  ])('keeps the order when the Razorpay answer is unclear (%s)', async (_, answer) => {
    razorpayConfigured();
    razorpayPayments(answer);
    const { product, order } = await heldOrder({ razorpayOrderId: 'order_x' });
    await expireUnpaidOrders({ now: LATER() });
    expect((await orderOf(order.id)).status).toBe('PENDING');
    expect(await stockOf(product.id)).toBe(0);
  });

  it('keeps an order with a Razorpay id when Razorpay is not configured to ask', async () => {
    vi.stubEnv('RAZORPAY_KEY_ID', '');
    vi.stubEnv('RAZORPAY_KEY_SECRET', '');
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', '');
    const calls = razorpayPayments([]);
    const { order } = await heldOrder({ razorpayOrderId: 'order_x' });
    const summary = await expireUnpaidOrders({ now: LATER() });
    expect(calls).toHaveLength(0);
    expect(summary.kept.map((k) => k.number)).toContain(order.number);
    expect((await orderOf(order.id)).status).toBe('PENDING');
  });

  it('never touches cash-on-delivery, paid, or already-moved orders', async () => {
    const cod = await heldOrder({ paymentMethod: 'COD', status: 'CONFIRMED' });
    const paid = await heldOrder({ paymentStatus: 'PAID', status: 'CONFIRMED' });
    const pendingPaid = await heldOrder({ paymentStatus: 'PAID' });
    await expireUnpaidOrders({ now: LATER() });
    expect((await orderOf(cod.order.id)).status).toBe('CONFIRMED');
    expect((await orderOf(paid.order.id)).status).toBe('CONFIRMED');
    expect((await orderOf(pendingPaid.order.id)).status).toBe('PENDING');
    expect(await stockOf(pendingPaid.product.id)).toBe(0);
  });

  it('pages past orders it must keep, so they cannot starve newer ones', async () => {
    razorpayConfigured();
    razorpayPayments(['captured']);
    // More kept orders than one batch, all older than the releasable one.
    for (let i = 0; i < 55; i += 1) {
      const kept = await makeOrder({ razorpayOrderId: `order_kept_${i}` });
      await prisma.order.update({ where: { id: kept.id }, data: { placedAt: new Date(Date.now() - 5 * 60 * 60_000) } });
    }
    const { product, order } = await heldOrder();
    const summary = await expireUnpaidOrders({ now: LATER() });
    expect(summary.released).toContain(order.number);
    expect(await stockOf(product.id)).toBe(1);
  });

  it('is idempotent: a second run restocks nothing twice', async () => {
    const { product } = await heldOrder();
    await expireUnpaidOrders({ now: LATER() });
    await expireUnpaidOrders({ now: LATER() });
    expect(await stockOf(product.id)).toBe(1);
  });

  it('routes a payment that lands after release to the late-payment path', async () => {
    const { order } = await heldOrder();
    await expireUnpaidOrders({ now: LATER() });
    // The Razorpay order id as checkout would have recorded it.
    await prisma.order.update({ where: { id: order.id }, data: { razorpayOrderId: 'order_late' } });

    const result = await confirmOrderPaid({
      orderNumber: order.number,
      razorpayOrderId: 'order_late',
      razorpayPaymentId: 'pay_late',
      amount: order.total,
      currency: 'INR',
      source: 'webhook',
    });
    expect(result.outcome).toBe('late-payment');
    const after = await orderOf(order.id);
    expect(after.status).toBe('CANCELLED');
    expect(after.paymentStatus).toBe('LATE_PAID');
  });
});

describe('GET /api/cron/expire-orders', () => {
  const call = (auth?: string) =>
    cron(new Request('http://localhost/api/cron/expire-orders', { headers: auth ? { authorization: auth } : {} }));

  it('refuses without the secret, and refuses everything when none is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await call('Bearer ')).status).toBe(401);
    vi.stubEnv('CRON_SECRET', CRON);
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
  });

  it('runs with the secret, releases, and reports counts only', async () => {
    vi.stubEnv('CRON_SECRET', CRON);
    const { product } = await heldOrder();
    await prisma.order.updateMany({ data: { placedAt: new Date(Date.now() - 3 * 60 * 60_000) } });
    const response = await call(`Bearer ${CRON}`);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['examined', 'kept', 'ok', 'released']);
    expect(body.released).toBeGreaterThanOrEqual(1);
    expect(await stockOf(product.id)).toBe(1);
  });
});
