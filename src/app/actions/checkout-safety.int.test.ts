import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import { addToCart } from '@/app/actions/cart';
import { placeOrder } from '@/app/actions/checkout';
import { hasOrderAccess } from '@/lib/order-access';
import { site } from '@/content/site';
import { testState, TestRedirect } from '@/test/state';
import { makeProduct, stockOf } from '@/test/fixtures';

/**
 * Checkout hardening: a replayed submission is the same order, never a second,
 * and the store's cash-on-delivery limit is a rule the server enforces.
 */

const initial = { status: 'idle' as const };
const KEY = () => `k${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.padEnd(20, '0');

function form(over: Record<string, string> = {}) {
  const data = new FormData();
  const fields: Record<string, string> = {
    fullName: 'Asha Rao',
    email: `asha-${Math.random().toString(36).slice(2)}@example.test`,
    phone: '9876543210',
    line1: '12 Temple Street',
    city: 'Srikalahasti',
    state: 'Andhra Pradesh',
    postalCode: '517644',
    country: 'India',
    paymentMethod: 'COD',
    ...over,
  };
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

async function place(over: Record<string, string> = {}) {
  try {
    return { state: await placeOrder(initial, form(over)), redirect: null as string | null };
  } catch (error) {
    if (error instanceof TestRedirect) return { state: null, redirect: error.url };
    throw error;
  }
}

const ordersFor = (productId: string) => prisma.order.findMany({ where: { items: { some: { productId } } } });
const cod = site.checkout as { codMaxTotal: number | null };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cod.codMaxTotal = null;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a replayed checkout submission', () => {
  it('returns the original order instead of failing on the emptied bag or creating another', async () => {
    const piece = await makeProduct({ stock: 1 });
    await addToCart(piece.id, 1);
    const key = KEY();

    const first = await place({ idempotencyKey: key });
    expect(first.redirect).toMatch(/^\/checkout\/confirmation\/SVL-/);

    const second = await place({ idempotencyKey: key });
    expect(second.redirect).toBe(first.redirect);
    expect(second.state).toBeNull();

    const orders = await ordersFor(piece.id);
    expect(orders).toHaveLength(1);
    expect(orders[0].idempotencyKey).toBe(key);
    expect(await stockOf(piece.id)).toBe(0);
    expect(await hasOrderAccess(orders[0].number)).toBe(true);
    // One order, one receipt.
    expect(testState.sent.filter((m) => /^Order SVL-\S+ received$/.test(m.subject) && m.to !== 'store@example.test')).toHaveLength(1);
  });

  it('three simultaneous submissions of one token make one order and all land on it', async () => {
    const piece = await makeProduct({ stock: 1 });
    await addToCart(piece.id, 1);
    const key = KEY();

    const results = await Promise.all([place({ idempotencyKey: key }), place({ idempotencyKey: key }), place({ idempotencyKey: key })]);

    const orders = await ordersFor(piece.id);
    expect(orders).toHaveLength(1);
    // Nobody is told the piece sold out from under them: the sale was theirs.
    expect(results.every((r) => r.redirect === `/checkout/confirmation/${orders[0].number}`)).toBe(true);
    expect(await stockOf(piece.id)).toBe(0);
  });

  it('a different token is a different attempt: with the bag already emptied it is refused, not duplicated', async () => {
    const piece = await makeProduct({ stock: 2 });
    await addToCart(piece.id, 1);
    await place({ idempotencyKey: KEY() });

    const other = await place({ idempotencyKey: KEY() });
    expect(other.state).toMatchObject({ status: 'error', message: 'Your bag is empty.' });
    expect(await ordersFor(piece.id)).toHaveLength(1);
  });

  it('ignores a malformed token and still places the order, without storing it', async () => {
    const piece = await makeProduct({ stock: 1 });
    await addToCart(piece.id, 1);

    const result = await place({ idempotencyKey: "x'; DROP TABLE \"Order\"; --" });
    expect(result.redirect).toMatch(/^\/checkout\/confirmation\//);
    const [order] = await ordersFor(piece.id);
    expect(order.idempotencyKey).toBeNull();
  });

  it('still works when the browser sent no token at all', async () => {
    const piece = await makeProduct({ stock: 1 });
    await addToCart(piece.id, 1);
    expect((await place()).redirect).toMatch(/^\/checkout\/confirmation\//);
  });
});

describe('the cash-on-delivery limit', () => {
  it('imposes nothing while the store has set none', async () => {
    const piece = await makeProduct({ stock: 1, price: 9_000_000 });
    await addToCart(piece.id, 1);
    expect(cod.codMaxTotal).toBeNull();
    expect((await place({ paymentMethod: 'COD' })).redirect).toMatch(/^\/checkout\/confirmation\//);
  });

  it('refuses COD above the limit on the server, takes nothing off sale, and points to online payment', async () => {
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_id');
    vi.stubEnv('RAZORPAY_KEY_SECRET', 'secret');
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'hook');
    cod.codMaxTotal = 1_000_000; // ₹10,000
    const piece = await makeProduct({ stock: 1, price: 2_500_000 });
    await addToCart(piece.id, 1);

    const { state } = await place({ paymentMethod: 'COD' });
    expect(state?.status).toBe('error');
    expect(state?.message).toContain('₹10,000');
    expect(state?.message).toMatch(/online payment/i);
    expect(await ordersFor(piece.id)).toHaveLength(0);
    expect(await stockOf(piece.id)).toBe(1);

    // The same bag may still be paid for online.
    expect((await place({ paymentMethod: 'RAZORPAY' })).redirect).toMatch(/^\/checkout\/confirmation\//);
  });

  it('allows COD at exactly the limit and below it', async () => {
    const piece = await makeProduct({ stock: 1, price: 1_000_000 });
    await addToCart(piece.id, 1);
    cod.codMaxTotal = 1_000_000 + 15_000; // price plus the flat shipping the bag is charged
    const result = await place({ paymentMethod: 'COD' });
    expect(result.redirect).toMatch(/^\/checkout\/confirmation\//);
  });

  it('says to write to the store when there is no online option to offer instead', async () => {
    cod.codMaxTotal = 100_000;
    const piece = await makeProduct({ stock: 1, price: 2_500_000 });
    await addToCart(piece.id, 1);
    const { state } = await place({ paymentMethod: 'COD' });
    expect(state?.message).toMatch(/write to us/i);
  });
});
