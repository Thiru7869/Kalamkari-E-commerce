import { beforeEach, describe, expect, it, vi } from 'vitest';

const limit = vi.fn();
const report = vi.fn();
vi.mock('@/lib/rate-limit', () => ({ limitByIp: (...args: unknown[]) => limit(...args) }));
vi.mock('@/lib/report-error', () => ({ reportError: (...args: unknown[]) => report(...args) }));

import { POST } from '@/app/api/client-error/route';

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(new Request('http://localhost/api/client-error', { method: 'POST', body, headers }));

beforeEach(() => {
  limit.mockReset().mockResolvedValue({ ok: true });
  report.mockReset();
});

describe('POST /api/client-error', () => {
  it('accepts a valid report with 204 and logs it without the query string', async () => {
    const response = await post(
      JSON.stringify({ message: 'boom', digest: 'abc', path: '/orders/track?email=a@b.in', boundary: 'route' }),
    );
    expect(response.status).toBe(204);
    expect(report).toHaveBeenCalledTimes(1);
    const [error, context] = report.mock.calls[0] as [Error, Record<string, unknown>];
    expect(error.message).toBe('boom');
    expect(context).toMatchObject({ source: 'browser', path: '/orders/track', digest: 'abc' });
  });

  it('rejects invalid JSON and an invalid shape with 400', async () => {
    expect((await post('not json')).status).toBe(400);
    expect((await post(JSON.stringify({ nope: 1 }))).status).toBe(400);
    expect((await post(JSON.stringify({ message: 'x', boundary: 'weird' }))).status).toBe(400);
    expect(report).not.toHaveBeenCalled();
  });

  it('rejects an oversized body with 413, declared or not', async () => {
    expect((await post('x', { 'content-length': '999999' })).status).toBe(413);
    expect((await post(JSON.stringify({ message: 'x'.repeat(3000), path: 'y'.repeat(3000) }))).status).toBe(413);
    expect(report).not.toHaveBeenCalled();
  });

  it('caps the body while reading it, so a chunked request with no Content-Length cannot be buffered whole', async () => {
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        if (pulled > 10_000) return controller.close();
        controller.enqueue(new TextEncoder().encode('x'.repeat(1024)));
      },
    });
    const request = new Request('http://localhost/api/client-error', { method: 'POST', body, duplex: 'half' } as RequestInit);
    expect(request.headers.get('content-length')).toBeNull();

    expect((await POST(request)).status).toBe(413);
    expect(pulled).toBeLessThan(20);
    expect(report).not.toHaveBeenCalled();
  });

  it('refuses a declared oversize before spending any of the address’s allowance', async () => {
    expect((await post('x', { 'content-length': '999999' })).status).toBe(413);
    expect(limit).not.toHaveBeenCalled();
  });

  it('accepts a small report that arrives without a Content-Length', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ message: 'streamed', boundary: 'global' }));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
    const request = new Request('http://localhost/api/client-error', { method: 'POST', body, duplex: 'half' } as RequestInit);
    expect((await POST(request)).status).toBe(204);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('answers 429 when the address is over its limit', async () => {
    limit.mockResolvedValue({ ok: false });
    expect((await post(JSON.stringify({ message: 'boom' }))).status).toBe(429);
    expect(report).not.toHaveBeenCalled();
  });
});
