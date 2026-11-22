import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRazorpayRefund } from '@/lib/payments';

/**
 * What Razorpay's answer to a refund request is taken to mean.
 *
 * The distinction that matters is `rejected` (a decision: nothing moved, the
 * amount may be freed) against `unknown` (no decision: a refund may exist, so
 * the amount stays held and a retry must reuse the same idempotency key).
 * Getting a transient answer filed under `rejected` lets the same money be
 * asked for twice.
 */

const params = { paymentId: 'pay_123', amountInPaise: 485_000, idempotencyKey: 'refund_row_1', orderNumber: 'SVL-TEST' };

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_keyid');
  vi.stubEnv('RAZORPAY_KEY_SECRET', 'secret');
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'hook');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('createRazorpayRefund', () => {
  it('sends the row id as the idempotency key, in the receipt and in the notes, with the amount in paise', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 'rfnd_1', amount: 485_000, status: 'pending' }));
    await createRazorpayRefund(params);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_123/refund');
    expect((init.headers as Record<string, string>)['X-Refund-Idempotency']).toBe('refund_row_1');
    expect(JSON.parse(String(init.body))).toMatchObject({
      amount: 485_000,
      receipt: 'refund_row_1',
      notes: { refundId: 'refund_row_1', orderNumber: 'SVL-TEST' },
    });
  });

  it('accepts a created refund and hands back what Razorpay said', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 'rfnd_1', amount: 485_000, status: 'processed' }));
    expect(await createRazorpayRefund(params)).toEqual({
      outcome: 'accepted',
      refund: { id: 'rfnd_1', amount: 485_000, status: 'processed' },
    });
  });

  it.each([400, 401, 404, 422])('treats a %s as a refusal, with Razorpay’s own reason', async (status) => {
    fetchMock.mockResolvedValue(Response.json({ error: { description: 'Nope, said the gateway.' } }, { status }));
    expect(await createRazorpayRefund(params)).toEqual({ outcome: 'rejected', reason: 'Nope, said the gateway.' });
  });

  it('keeps a generic reason when a refusal has no readable body', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 400 }));
    expect(await createRazorpayRefund(params)).toMatchObject({ outcome: 'rejected', reason: expect.stringContaining('400') });
  });

  it.each([429, 408])('treats a %s as transient: not a refusal, so the amount stays held', async (status) => {
    fetchMock.mockResolvedValue(Response.json({ error: { description: 'Too many requests' } }, { status }));
    const result = await createRazorpayRefund(params);
    expect(result.outcome).toBe('unknown');
    expect(result).not.toMatchObject({ outcome: 'rejected' });
  });

  it.each([500, 502, 503, 504])('treats a %s as unknown, never as failed', async (status) => {
    fetchMock.mockResolvedValue(new Response('bad gateway', { status }));
    expect(await createRazorpayRefund(params)).toMatchObject({ outcome: 'unknown' });
  });

  it('treats a network error or timeout as unknown', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'));
    expect(await createRazorpayRefund(params)).toMatchObject({ outcome: 'unknown' });
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    fetchMock.mockRejectedValue(timeout);
    expect(await createRazorpayRefund(params)).toEqual({ outcome: 'unknown', reason: 'TimeoutError' });
  });

  it('treats a 200 with an unreadable or id-less body as unknown: a refund may exist', async () => {
    fetchMock.mockResolvedValue(new Response('not json', { status: 200 }));
    expect(await createRazorpayRefund(params)).toMatchObject({ outcome: 'unknown' });
    fetchMock.mockResolvedValue(Response.json({ status: 'pending' }));
    expect(await createRazorpayRefund(params)).toMatchObject({ outcome: 'unknown' });
  });

  it('a retry after a 429 sends the same key, and a success then settles it', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('slow down', { status: 429 }))
      .mockResolvedValueOnce(Response.json({ id: 'rfnd_9', amount: 485_000, status: 'pending' }));

    expect((await createRazorpayRefund(params)).outcome).toBe('unknown');
    expect((await createRazorpayRefund(params)).outcome).toBe('accepted');

    const keys = fetchMock.mock.calls.map(([, init]) => (init.headers as Record<string, string>)['X-Refund-Idempotency']);
    expect(keys).toEqual(['refund_row_1', 'refund_row_1']);
  });
});
