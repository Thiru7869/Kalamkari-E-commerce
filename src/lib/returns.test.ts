import { describe, expect, it } from 'vitest';
import { site } from '@/content/site';
import { codAllowed, codMaxTotal, parseIdempotencyKey } from '@/lib/checkout-rules';
import {
  RETURN_STATUSES,
  canMoveReturn,
  isOpenReturn,
  returnEligibility,
  returnTargets,
  returnWindowEnds,
} from '@/lib/returns';

const DAY = 24 * 60 * 60 * 1000;
const delivered = new Date('2026-03-10T12:00:00Z');
const at = (days: number, extraMs = 0) => new Date(delivered.getTime() + days * DAY + extraMs);

describe('return window', () => {
  it('reads its length from the one number the shipping page prints', () => {
    expect(site.shipping.returnWindowDays).toBe(7);
    expect(returnWindowEnds(delivered)?.getTime()).toBe(at(7).getTime());
  });

  it('is open on the last instant and closed one millisecond later', () => {
    const order = { status: 'DELIVERED', deliveredAt: delivered };
    expect(returnEligibility(order, at(0))).toMatchObject({ ok: true });
    expect(returnEligibility(order, at(7))).toMatchObject({ ok: true });
    expect(returnEligibility(order, at(7, 1))).toEqual({ ok: false, reason: 'window-closed' });
  });

  it('honours a different length when asked', () => {
    const order = { status: 'DELIVERED', deliveredAt: delivered };
    expect(returnEligibility(order, at(10), 14)).toMatchObject({ ok: true });
    expect(returnEligibility(order, at(15), 14)).toMatchObject({ ok: false });
  });

  it('is never open for an order that was not delivered, or has no delivery date', () => {
    expect(returnEligibility({ status: 'SHIPPED', deliveredAt: null })).toEqual({ ok: false, reason: 'not-delivered' });
    expect(returnEligibility({ status: 'DELIVERED', deliveredAt: null })).toEqual({ ok: false, reason: 'not-delivered' });
    expect(returnEligibility({ status: 'CANCELLED', deliveredAt: delivered }, at(1))).toEqual({
      ok: false,
      reason: 'not-delivered',
    });
  });

  it('is measured from delivery, not from when the order was placed', () => {
    // An order painted over weeks and delivered yesterday is well inside its window.
    expect(returnEligibility({ status: 'DELIVERED', deliveredAt: at(0) }, at(1))).toMatchObject({ ok: true });
  });
});

describe('a piece comes back once', () => {
  const order = { status: 'DELIVERED', deliveredAt: delivered };

  it('is closed for good once a piece has been received on the order, even inside the window', () => {
    expect(returnEligibility({ ...order, pieceReceived: true }, at(1))).toEqual({ ok: false, reason: 'already-returned' });
    expect(returnEligibility({ ...order, pieceReceived: true }, at(0))).toEqual({ ok: false, reason: 'already-returned' });
  });

  it('is unaffected when nothing was received: rejected or never-arrived returns do not count', () => {
    expect(returnEligibility({ ...order, pieceReceived: false }, at(1))).toMatchObject({ ok: true });
    expect(returnEligibility(order, at(1))).toMatchObject({ ok: true });
  });

  it('still says "not delivered" first, and "window closed" for an order with nothing received', () => {
    expect(returnEligibility({ status: 'SHIPPED', deliveredAt: null, pieceReceived: true })).toEqual({
      ok: false,
      reason: 'not-delivered',
    });
    expect(returnEligibility(order, at(8))).toEqual({ ok: false, reason: 'window-closed' });
  });
});

describe('return transitions', () => {
  it('allows exactly the documented moves', () => {
    expect(returnTargets('REQUESTED')).toEqual(['APPROVED', 'REJECTED']);
    expect(returnTargets('APPROVED')).toEqual(['RECEIVED', 'CLOSED']);
    expect(returnTargets('RECEIVED')).toEqual(['CLOSED']);
    expect(returnTargets('REJECTED')).toEqual([]);
    expect(returnTargets('CLOSED')).toEqual([]);
  });

  it('allows nothing from an unknown state, and never a skip or a step backwards', () => {
    expect(returnTargets('???')).toEqual([]);
    expect(canMoveReturn('REQUESTED', 'RECEIVED')).toBe(false);
    expect(canMoveReturn('REQUESTED', 'CLOSED')).toBe(false);
    expect(canMoveReturn('RECEIVED', 'APPROVED')).toBe(false);
    expect(canMoveReturn('CLOSED', 'REQUESTED')).toBe(false);
  });

  it('counts requested, approved and received as open, and rejected and closed as not', () => {
    expect(RETURN_STATUSES.filter(isOpenReturn)).toEqual(['REQUESTED', 'APPROVED', 'RECEIVED']);
  });
});

describe('cash-on-delivery limit', () => {
  it('is unset, so imposes no limit, until the store chooses one', () => {
    expect(site.checkout.codMaxTotal).toBeNull();
    expect(codMaxTotal()).toBeNull();
    expect(codAllowed(99_999_999)).toBe(true);
  });

  it('allows an order at the limit and refuses one paisa over', () => {
    expect(codAllowed(1_000_000, 1_000_000)).toBe(true);
    expect(codAllowed(1_000_001, 1_000_000)).toBe(false);
  });
});

describe('checkout idempotency token', () => {
  it.each(['a'.repeat(16), 'Ab3_-'.repeat(8), 'f'.repeat(36), 'x'.repeat(64)])('accepts %s', (token) => {
    expect(parseIdempotencyKey(token)).toBe(token);
  });

  it.each(['', 'short', 'x'.repeat(65), 'has space in it 1234', "quote'quote'quote'1234", '../../etc/passwd', 123, null, undefined, {}])(
    'rejects %j',
    (token) => expect(parseIdempotencyKey(token)).toBeUndefined(),
  );
});
