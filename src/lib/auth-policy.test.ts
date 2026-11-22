import { describe, expect, it } from 'vitest';
import { googleEmailIsVerified, MAGIC_LINK_MAX_AGE_SECONDS } from '@/lib/auth-policy';

describe('Google sign-in', () => {
  it('requires the address to be verified, exactly', () => {
    expect(googleEmailIsVerified({ email_verified: true })).toBe(true);
    for (const profile of [{ email_verified: false }, {}, { email_verified: 'true' }, { email_verified: 1 }, null, undefined]) {
      expect(googleEmailIsVerified(profile)).toBe(false);
    }
  });
});

describe('magic link lifetime', () => {
  it('is minutes, not the Auth.js default of a day', () => {
    expect(MAGIC_LINK_MAX_AGE_SECONDS).toBeGreaterThanOrEqual(10 * 60);
    expect(MAGIC_LINK_MAX_AGE_SECONDS).toBeLessThanOrEqual(60 * 60);
  });
});
