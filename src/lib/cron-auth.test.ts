import { describe, expect, it } from 'vitest';
import { cronAuthorised } from '@/lib/cron-auth';

const SECRET = 'a-long-random-cron-secret-0123456789abcdef';

describe('cronAuthorised', () => {
  it('accepts exactly the bearer token Vercel Cron sends', () => {
    expect(cronAuthorised(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it.each([null, '', SECRET, `Bearer ${SECRET}x`, `bearer ${SECRET}`, 'Bearer wrong'])('refuses %j', (header) => {
    expect(cronAuthorised(header, SECRET)).toBe(false);
  });

  it('refuses everything when no secret is configured', () => {
    expect(cronAuthorised('Bearer ', undefined)).toBe(false);
    expect(cronAuthorised('Bearer ', '')).toBe(false);
    expect(cronAuthorised('Bearer undefined', undefined)).toBe(false);
  });
});
