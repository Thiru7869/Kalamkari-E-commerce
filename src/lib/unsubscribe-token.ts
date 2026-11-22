import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The signed link that lets a newsletter subscriber withdraw without signing in.
 *
 * Wire format: `v1.<base64url(email)>.<base64url(hmac)>`, keyed by `AUTH_SECRET`
 * with its own domain-separation context, so a token minted here can never be
 * mistaken for an order-access grant (or the reverse) even though the same
 * secret signs both.
 *
 * **It does not expire.** A newsletter sits in an inbox for years and the link
 * at its foot has to keep working: the harm of an expired unsubscribe link is a
 * person who cannot stop the email. The token can do exactly one thing, remove
 * the one address it names from the list, so a leaked one is a nuisance to that
 * subscriber and to nobody else. Rotating `AUTH_SECRET` revokes all of them.
 *
 * Pure functions with the secret passed in, so every rejection is unit-testable.
 */

const VERSION = 'v1';
const CONTEXT = 'svl.unsubscribe.v1';
const MAX_EMAIL = 254;

function mac(secret: string, body: string): Buffer {
  return createHmac('sha256', secret).update(`${CONTEXT}.${body}`).digest();
}

export function signUnsubscribe(email: string, secret: string): string {
  const body = Buffer.from(email.trim().toLowerCase(), 'utf8').toString('base64url');
  return `${VERSION}.${body}.${mac(secret, body).toString('base64url')}`;
}

/** The address a token names, or `null` for anything that is not a token we signed. */
export function readUnsubscribe(value: string | null | undefined, secret: string): string | null {
  if (!value || value.length > 600) return null;
  const parts = value.split('.');
  if (parts.length !== 3 || parts[0] !== VERSION) return null;
  const [, body, signature] = parts;

  const expected = mac(secret, body);
  let given: Buffer;
  try {
    given = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const email = Buffer.from(body, 'base64url').toString('utf8');
  if (!email || email.length > MAX_EMAIL || !email.includes('@')) return null;
  return email;
}

/** `a***@example.com`: enough for a person to recognise their own address, not to learn one. */
export function maskEmail(email: string): string {
  const [local, domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}
