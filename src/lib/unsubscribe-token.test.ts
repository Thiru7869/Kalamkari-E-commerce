import { describe, expect, it } from 'vitest';
import { signGrants } from '@/lib/order-access-token';
import { maskEmail, readUnsubscribe, signUnsubscribe } from '@/lib/unsubscribe-token';

const SECRET = 'a-test-secret-that-is-long-enough-0123456789';
const OTHER = 'a-different-secret-that-is-also-long-enough-99';

describe('unsubscribe token', () => {
  it('round-trips the address it signed, lower-cased', () => {
    expect(readUnsubscribe(signUnsubscribe('  Asha.Rao@Example.IN ', SECRET), SECRET)).toBe('asha.rao@example.in');
  });

  it('does not expire: there is no clock input at all', () => {
    expect(readUnsubscribe(signUnsubscribe('a@b.in', SECRET), SECRET)).toBe('a@b.in');
  });

  it('rejects a token signed with a different secret', () => {
    expect(readUnsubscribe(signUnsubscribe('a@b.in', OTHER), SECRET)).toBeNull();
  });

  it('rejects a token whose address was swapped for another, keeping the old signature', () => {
    const [v, , sig] = signUnsubscribe('victim@b.in', SECRET).split('.');
    const forged = [v, Buffer.from('attacker@b.in').toString('base64url'), sig].join('.');
    expect(readUnsubscribe(forged, SECRET)).toBeNull();
  });

  it('rejects a tampered signature, a wrong version and a truncated value', () => {
    const good = signUnsubscribe('a@b.in', SECRET);
    expect(readUnsubscribe(good.slice(0, -2) + 'AA', SECRET)).toBeNull();
    expect(readUnsubscribe(good.replace('v1.', 'v2.'), SECRET)).toBeNull();
    expect(readUnsubscribe(good.slice(0, 20), SECRET)).toBeNull();
  });

  it('rejects empty, missing and absurdly long values', () => {
    for (const value of ['', null, undefined, 'x', 'a.b', 'a.b.c.d', 'v1..', 'x'.repeat(5000)]) {
      expect(readUnsubscribe(value as string, SECRET)).toBeNull();
    }
  });

  it('is not interchangeable with an order-access grant, though one secret signs both', () => {
    const grant = signGrants([{ number: 'SVL-2A7F4C9H', expiresAt: 9_999_999_999 }], SECRET);
    expect(readUnsubscribe(grant, SECRET)).toBeNull();
  });

  it('masks an address for display', () => {
    expect(maskEmail('asha.rao@example.in')).toBe('a***@example.in');
  });
});
