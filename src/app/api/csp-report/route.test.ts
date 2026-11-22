import { beforeEach, describe, expect, it, vi } from 'vitest';

const limit = vi.fn();
const warn = vi.fn();
vi.mock('@/lib/rate-limit', () => ({ limitByIp: (...args: unknown[]) => limit(...args) }));
vi.mock('@/lib/log', () => ({
  log: { warn: (...args: unknown[]) => warn(...args), info: vi.fn(), error: vi.fn() },
}));

import { POST } from '@/app/api/csp-report/route';

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(new Request('http://localhost/api/csp-report', { method: 'POST', body, headers }));

const legacy = JSON.stringify({
  'csp-report': {
    'document-uri': 'https://shop.example/product/x?email=a@b.in',
    'effective-directive': 'script-src',
    'blocked-uri': 'inline',
    disposition: 'report',
  },
});

beforeEach(() => {
  limit.mockReset().mockResolvedValue({ ok: true });
  warn.mockReset();
});

describe('POST /api/csp-report', () => {
  it('logs a violation with the page path only, and answers 204 with no body', async () => {
    const response = await post(legacy, { 'content-type': 'application/csp-report' });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(warn).toHaveBeenCalledWith(
      'csp.violation',
      expect.objectContaining({ directive: 'script-src', page: '/product/x' }),
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain('a@b.in');
  });

  it('accepts the Reporting API content type too', async () => {
    const body = JSON.stringify([
      { type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'data', documentURL: 'https://s.example/' } },
    ]);
    expect((await post(body, { 'content-type': 'application/reports+json' })).status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('answers 204 and logs nothing for JSON that is not a report', async () => {
    expect((await post('{"hello":1}')).status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it('rejects bad JSON with 400, oversized bodies with 413, and a flood with 429', async () => {
    expect((await post('not json')).status).toBe(400);
    expect((await post('x', { 'content-length': '999999' })).status).toBe(413);
    expect((await post('x'.repeat(20_000))).status).toBe(413);
    limit.mockResolvedValue({ ok: false });
    expect((await post(legacy)).status).toBe(429);
    expect(warn).not.toHaveBeenCalled();
  });
});
