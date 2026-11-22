import { describe, expect, it } from 'vitest';
import { isProductionDeployment, mailDeliveryAllowed } from '@/lib/env';
import { assertProductionEnv, productionEnvProblems } from '@/lib/env-production';

/**
 * The production safeguards. Every rule is keyed on VERCEL_ENV=production, never
 * NODE_ENV, because CI and Vercel previews build with NODE_ENV=production and
 * must keep passing.
 */

/** A configuration that is fine for the live deployment. Tests break one thing at a time. */
const goodProduction = (over: Record<string, string | undefined> = {}) => ({
  VERCEL_ENV: 'production',
  NODE_ENV: 'production',
  AUTH_SECRET: 'a-long-random-production-secret-0123456789',
  NEXT_PUBLIC_SITE_URL: 'https://www.example-store.in',
  DATABASE_URL: 'postgresql://u:p@ep-cool-123-pooler.neon.tech/db',
  DIRECT_DATABASE_URL: 'postgresql://u:p@ep-cool-123.neon.tech/db',
  ...over,
});

describe('productionEnvProblems', () => {
  it('accepts a sound production configuration, with cash on delivery only and no mail', () => {
    expect(productionEnvProblems(goodProduction())).toEqual([]);
  });

  it('checks nothing outside the production deployment, whatever is wrong', () => {
    const broken = { NODE_ENV: 'production', AUTH_SECRET: 'x', NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' };
    expect(productionEnvProblems({ ...broken, VERCEL_ENV: 'preview' })).toEqual([]);
    expect(productionEnvProblems(broken)).toEqual([]);
  });

  it('passes the CI configuration, which builds with NODE_ENV=production and throwaway values', () => {
    expect(
      productionEnvProblems({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://svl:pw@localhost:5432/kalamkari',
        AUTH_SECRET: 'ci-only-not-a-real-secret-value-000000000000',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
      }),
    ).toEqual([]);
  });

  it.each([
    ['missing', undefined, 'AUTH_SECRET is not set'],
    ['short', 'too-short', 'shorter than 32'],
    ['the development value', 'development-only-secret-never-used-in-production-0000', 'development value'],
  ])('rejects an AUTH_SECRET that is %s', (_label, secret, text) => {
    expect(productionEnvProblems(goodProduction({ AUTH_SECRET: secret })).join(' ')).toContain(text);
  });

  it.each([
    [undefined, 'NEXT_PUBLIC_SITE_URL is not set'],
    ['http://localhost:3000', 'localhost'],
    ['http://127.0.0.1:3000', 'localhost'],
    ['not a url', 'not a valid URL'],
    ['http://shop.example.in', 'https://'],
  ])('rejects NEXT_PUBLIC_SITE_URL = %s', (value, text) => {
    expect(productionEnvProblems(goodProduction({ NEXT_PUBLIC_SITE_URL: value })).join(' ')).toContain(text);
  });

  it('rejects a stale localhost NEXTAUTH_URL but does not require one', () => {
    expect(productionEnvProblems(goodProduction({ NEXTAUTH_URL: 'http://localhost:3000' })).join(' ')).toContain(
      'NEXTAUTH_URL',
    );
    expect(productionEnvProblems(goodProduction({ NEXTAUTH_URL: 'https://www.example-store.in' }))).toEqual([]);
  });

  it('requires both database URLs and refuses a local one', () => {
    expect(productionEnvProblems(goodProduction({ DATABASE_URL: undefined })).join(' ')).toContain(
      'DATABASE_URL is not set',
    );
    expect(productionEnvProblems(goodProduction({ DIRECT_DATABASE_URL: '' })).join(' ')).toContain(
      'DIRECT_DATABASE_URL is not set',
    );
    expect(
      productionEnvProblems(goodProduction({ DATABASE_URL: 'postgresql://svl:pw@127.0.0.1:54320/kalamkari_dev' })).join(
        ' ',
      ),
    ).toContain('local database');
  });

  it('rejects partly configured Razorpay and names what is missing', () => {
    const partial = productionEnvProblems(goodProduction({ RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 's' }));
    expect(partial.join(' ')).toContain('RAZORPAY_WEBHOOK_SECRET');
    expect(
      productionEnvProblems(
        goodProduction({ RAZORPAY_KEY_ID: 'a', RAZORPAY_KEY_SECRET: 'b', RAZORPAY_WEBHOOK_SECRET: 'c' }),
      ),
    ).toEqual([]);
  });

  it('rejects an SMTP host without its credentials and sender', () => {
    const text = productionEnvProblems(goodProduction({ EMAIL_SERVER_HOST: 'smtp.example.test' })).join(' ');
    expect(text).toContain('EMAIL_SERVER_USER');
    expect(text).toContain('EMAIL_SERVER_PASSWORD');
    expect(text).toContain('EMAIL_FROM');
  });

  it('never prints a value', () => {
    const text = productionEnvProblems(
      goodProduction({ AUTH_SECRET: 'short-hunter2', DATABASE_URL: 'postgresql://user:hunter2@localhost/db' }),
    ).join('\n');
    expect(text).not.toContain('hunter2');
  });
});

describe('assertProductionEnv', () => {
  it('throws one error that lists every problem', () => {
    expect(() => assertProductionEnv(goodProduction({ AUTH_SECRET: '', NEXT_PUBLIC_SITE_URL: '' }))).toThrow(
      /AUTH_SECRET[\s\S]*NEXT_PUBLIC_SITE_URL/,
    );
  });

  it('is silent when fine', () => {
    expect(() => assertProductionEnv(goodProduction())).not.toThrow();
  });
});

describe('isProductionDeployment and mailDeliveryAllowed', () => {
  it('is production only for VERCEL_ENV=production', () => {
    expect(isProductionDeployment({ VERCEL_ENV: 'production' })).toBe(true);
    expect(isProductionDeployment({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(isProductionDeployment({ NODE_ENV: 'production' })).toBe(false);
  });

  it('delivers in production, and off Vercel in production, but never from a preview or in development', () => {
    expect(mailDeliveryAllowed({ NODE_ENV: 'production', VERCEL_ENV: 'production' })).toBe(true);
    expect(mailDeliveryAllowed({ NODE_ENV: 'production' })).toBe(true);
    expect(mailDeliveryAllowed({ NODE_ENV: 'production', VERCEL_ENV: 'preview' })).toBe(false);
    expect(mailDeliveryAllowed({ NODE_ENV: 'development' })).toBe(false);
    expect(mailDeliveryAllowed({ NODE_ENV: 'test' })).toBe(false);
  });
});
