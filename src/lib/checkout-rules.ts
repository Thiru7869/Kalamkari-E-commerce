import { site } from '@/content/site';

/**
 * Rules the store may set on checkout. Pure, so the checkout page, the form and
 * the server action all read the same answer.
 */

/** The largest order payable on delivery, in paise, or null when the store has set none. */
export function codMaxTotal(): number | null {
  const value = site.checkout.codMaxTotal;
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** Whether cash on delivery may be used for an order of this total (paise). */
export function codAllowed(total: number, limit: number | null = codMaxTotal()): boolean {
  return limit === null || total <= limit;
}

/** A random token as minted in the browser: 16–64 characters of letters, digits, - and _. */
const KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** The checkout idempotency token if it is well formed, else undefined. */
export function parseIdempotencyKey(value: unknown): string | undefined {
  return typeof value === 'string' && KEY_PATTERN.test(value) ? value : undefined;
}
