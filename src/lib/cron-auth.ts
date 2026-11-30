import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Whether a request carries the scheduled-job secret, as Vercel Cron sends it
 * (`Authorization: Bearer <CRON_SECRET>`). False whenever no secret is set, so
 * an unset variable closes the job rather than opening it. Compared over
 * fixed-length digests, in constant time.
 */
export function cronAuthorised(header: string | null, secret: string | undefined): boolean {
  const expected = secret?.trim();
  if (!expected || !header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${expected}`));
}
