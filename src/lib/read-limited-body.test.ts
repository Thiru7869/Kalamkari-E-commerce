import { describe, expect, it } from 'vitest';
import { readBodyWithLimit } from '@/lib/read-limited-body';

/**
 * Request bodies here are built as streams with no Content-Length, which is what
 * a chunked upload looks like to a route handler: the header cannot be relied on.
 */

/** A request whose body arrives in `chunks` chunks of `size` bytes, counting how many were pulled. */
function streamed(chunks: number, size: number, headers: Record<string, string> = {}) {
  const state = { pulled: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.pulled >= chunks) return controller.close();
      state.pulled += 1;
      controller.enqueue(new Uint8Array(size).fill(7));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  const request = new Request('http://localhost/x', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);
  return { request, state };
}

describe('readBodyWithLimit', () => {
  it('returns the bytes of a body inside the limit, with no Content-Length at all', async () => {
    const { request } = streamed(4, 100);
    expect(request.headers.get('content-length')).toBeNull();
    const result = await readBodyWithLimit(request, 1000);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.bytes.byteLength).toBe(400);
  });

  it('accepts a body of exactly the limit and refuses one byte more', async () => {
    expect((await readBodyWithLimit(streamed(4, 250).request, 1000)).ok).toBe(true);
    expect((await readBodyWithLimit(streamed(4, 250).request, 999)).ok).toBe(false);
  });

  it('refuses an oversized body with no Content-Length, and stops reading it', async () => {
    const { request, state } = streamed(10_000, 1024); // would be ~10 MB
    const result = await readBodyWithLimit(request, 4096);
    expect(result).toEqual({ ok: false, reason: 'too-large' });
    expect(state.cancelled).toBe(true);
    expect(state.pulled).toBeLessThan(20); // the limit bounded the read, not the sender
  });

  it('refuses a declared size over the limit without reading anything', async () => {
    const { request } = streamed(5, 10, { 'content-length': '999999' });
    expect(await readBodyWithLimit(request, 1000)).toEqual({ ok: false, reason: 'too-large' });
    expect(request.bodyUsed).toBe(false); // never even locked for reading
  });

  it('is not fooled by a Content-Length that understates the body', async () => {
    const { request, state } = streamed(10_000, 1024, { 'content-length': '10' });
    expect(await readBodyWithLimit(request, 4096)).toEqual({ ok: false, reason: 'too-large' });
    expect(state.pulled).toBeLessThan(20);
  });

  it('reads a request with no body as empty', async () => {
    const result = await readBodyWithLimit(new Request('http://localhost/x', { method: 'POST' }), 10);
    expect(result).toEqual({ ok: true, bytes: new Uint8Array(0) });
  });
});
