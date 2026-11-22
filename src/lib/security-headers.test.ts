import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The response headers every page carries, read from the real next.config.mjs.
 */

type Header = { key: string; value: string };

async function headersFor(vercelEnv: string | undefined): Promise<Header[]> {
  if (vercelEnv === undefined) vi.stubEnv('VERCEL_ENV', '');
  else vi.stubEnv('VERCEL_ENV', vercelEnv);
  const url = pathToFileURL(join(process.cwd(), 'next.config.mjs')).href;
  const config = (await import(/* @vite-ignore */ `${url}?t=${Math.random()}`)).default;
  const rules = (await config.headers()) as { source: string; headers: Header[] }[];
  return rules.find((r) => r.source === '/:path*')!.headers;
}
const get = (headers: Header[], key: string) => headers.find((h) => h.key === key)?.value;

afterEach(() => vi.unstubAllEnvs());

describe('Content-Security-Policy', () => {
  it('is still report-only: nothing enforces it until the end-to-end run is clean', async () => {
    const headers = await headersFor('production');
    expect(get(headers, 'Content-Security-Policy-Report-Only')).toBeTruthy();
    expect(get(headers, 'Content-Security-Policy')).toBeUndefined();
  });

  it('no longer allows eval, and does not ship the directive a report-only policy ignores', async () => {
    const csp = get(await headersFor('production'), 'Content-Security-Policy-Report-Only')!;
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('reports to the first-party endpoint, by both mechanisms', async () => {
    const headers = await headersFor('production');
    const csp = get(headers, 'Content-Security-Policy-Report-Only')!;
    expect(csp).toContain('report-uri /api/csp-report');
    expect(csp).toContain('report-to csp');
    expect(get(headers, 'Reporting-Endpoints')).toBe('csp="/api/csp-report"');
  });

  it('keeps Razorpay checkout working', async () => {
    const csp = get(await headersFor('production'), 'Content-Security-Policy-Report-Only')!;
    const directive = (name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';
    expect(directive('script-src')).toContain('https://checkout.razorpay.com');
    expect(directive('frame-src')).toContain('https://checkout.razorpay.com');
    expect(directive('connect-src')).toContain('https://api.razorpay.com');
  });

  it('stays closed everywhere else', async () => {
    const csp = get(await headersFor('production'), 'Content-Security-Policy-Report-Only')!;
    for (const d of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'"]) {
      expect(csp).toContain(d);
    }
  });
});

describe('Strict-Transport-Security', () => {
  it.each([undefined, '', 'preview', 'development'])('is not sent when VERCEL_ENV is %j', async (env) => {
    expect(get(await headersFor(env), 'Strict-Transport-Security')).toBeUndefined();
  });

  it('is sent by the live production deployment, moderate, with no subdomains and no preload', async () => {
    const hsts = get(await headersFor('production'), 'Strict-Transport-Security')!;
    expect(hsts).toMatch(/^max-age=\d+$/);
    const seconds = Number(hsts.split('=')[1]);
    expect(seconds).toBeGreaterThanOrEqual(60 * 60 * 24 * 30);
    expect(seconds).toBeLessThanOrEqual(60 * 60 * 24 * 365);
    expect(hsts).not.toMatch(/includeSubDomains|preload/i);
  });
});

describe('other headers', () => {
  it('keeps nosniff, frame, referrer and a tight Permissions-Policy', async () => {
    const headers = await headersFor('production');
    expect(get(headers, 'X-Content-Type-Options')).toBe('nosniff');
    expect(get(headers, 'X-Frame-Options')).toBe('SAMEORIGIN');
    expect(get(headers, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    const policy = get(headers, 'Permissions-Policy')!;
    for (const feature of ['camera=()', 'microphone=()', 'geolocation=()']) expect(policy).toContain(feature);
  });
});
