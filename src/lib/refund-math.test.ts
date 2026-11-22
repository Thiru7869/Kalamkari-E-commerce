import { describe, expect, it } from 'vitest';
import {
  checkRefundAmount,
  paidAmount,
  paymentStatusAfterRefund,
  refundRupeesToPaise,
  summariseRefunds,
} from '@/lib/refund-math';

const online = (paymentStatus: string, status = 'CONFIRMED') => ({
  total: 500_000,
  paymentMethod: 'RAZORPAY',
  paymentStatus,
  status,
});

describe('paidAmount', () => {
  it.each(['PAID', 'REFUND_PENDING', 'LATE_PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'])(
    'counts an online order whose payment is %s as paid in full',
    (paymentStatus) => expect(paidAmount(online(paymentStatus))).toBe(500_000),
  );

  it.each(['PENDING', 'FAILED'])('counts an online order that is %s as nothing paid', (paymentStatus) =>
    expect(paidAmount(online(paymentStatus, 'PENDING'))).toBe(0),
  );

  it('counts a cash order as paid only once it has been delivered', () => {
    const cod = (status: string) => ({ total: 300_000, paymentMethod: 'COD', paymentStatus: 'PENDING', status });
    expect(paidAmount(cod('CONFIRMED'))).toBe(0);
    expect(paidAmount(cod('SHIPPED'))).toBe(0);
    expect(paidAmount(cod('CANCELLED'))).toBe(0);
    expect(paidAmount(cod('DELIVERED'))).toBe(300_000);
  });
});

describe('summariseRefunds', () => {
  it('counts processed and manual refunds as gone, pending as reserved, and failed as nothing', () => {
    const summary = summariseRefunds(500_000, [
      { amount: 100_000, status: 'PROCESSED' },
      { amount: 50_000, status: 'MANUAL' },
      { amount: 70_000, status: 'PENDING' },
      { amount: 999_999, status: 'FAILED' },
    ]);
    expect(summary).toEqual({ paid: 500_000, refunded: 150_000, pending: 70_000, remaining: 280_000 });
  });

  it('never reports a negative remainder, even after an over-refund made outside the store', () => {
    expect(summariseRefunds(100_000, [{ amount: 150_000, status: 'PROCESSED' }]).remaining).toBe(0);
  });

  it('has nothing to refund when nothing was paid', () => {
    expect(summariseRefunds(0, []).remaining).toBe(0);
  });
});

describe('paymentStatusAfterRefund', () => {
  it('says REFUNDED only when everything paid has gone back', () => {
    expect(paymentStatusAfterRefund(500_000, 500_000)).toBe('REFUNDED');
    expect(paymentStatusAfterRefund(500_000, 600_000)).toBe('REFUNDED');
  });
  it('says PARTIALLY_REFUNDED for anything less, down to one paisa', () => {
    expect(paymentStatusAfterRefund(500_000, 499_999)).toBe('PARTIALLY_REFUNDED');
    expect(paymentStatusAfterRefund(500_000, 1)).toBe('PARTIALLY_REFUNDED');
  });
  it('says nothing when no money has gone back or nothing was paid', () => {
    expect(paymentStatusAfterRefund(500_000, 0)).toBeNull();
    expect(paymentStatusAfterRefund(0, 0)).toBeNull();
  });
});

describe('checkRefundAmount', () => {
  const summary = { paid: 500_000, refunded: 100_000, pending: 50_000, remaining: 350_000 };

  it('accepts up to exactly what remains', () => {
    expect(checkRefundAmount(350_000, summary)).toEqual({ ok: true, amount: 350_000 });
    expect(checkRefundAmount(1, summary)).toEqual({ ok: true, amount: 1 });
  });
  it('refuses one paisa more than remains', () => {
    expect(checkRefundAmount(350_001, summary)).toMatchObject({ ok: false });
  });
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('refuses %s', (amount) => {
    expect(checkRefundAmount(amount, summary)).toMatchObject({ ok: false });
  });
  it('explains the difference between "all refunded" and "not paid"', () => {
    const none = checkRefundAmount(100, { ...summary, remaining: 0 });
    const unpaid = checkRefundAmount(100, { paid: 0, refunded: 0, pending: 0, remaining: 0 });
    expect(none).toMatchObject({ ok: false, error: expect.stringContaining('already been refunded') });
    expect(unpaid).toMatchObject({ ok: false, error: expect.stringContaining('Nothing has been paid') });
  });
});

describe('refundRupeesToPaise', () => {
  it.each([
    ['4850', 485_000],
    ['4850.5', 485_050],
    ['4850.50', 485_050],
    ['1999.99', 199_999],
    ['0.01', 1],
    ['1,25,000', 12_500_000],
    [' 10 ', 1_000],
    [250, 25_000],
  ])('turns %j into %i paise without float arithmetic', (input, expected) => {
    expect(refundRupeesToPaise(input)).toBe(expected);
  });

  it.each(['', '0', '0.00', '-1', '1.234', '12.', '.5', 'abc', '1e3', '123456789', null, undefined])(
    'refuses %j',
    (input) => expect(refundRupeesToPaise(input as never)).toBeNull(),
  );
});
