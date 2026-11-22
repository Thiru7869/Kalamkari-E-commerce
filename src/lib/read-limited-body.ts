/**
 * Reads a request body, refusing to hold more than `maxBytes` of it.
 *
 * `Content-Length` is a claim the sender makes, and a chunked request makes no
 * claim at all, so a check on the header alone stops nothing: `request.text()`
 * and `request.formData()` will buffer however much arrives. This counts the
 * bytes as they stream in and cancels the stream the moment the limit is
 * crossed, so the cost of a hostile body is bounded by the limit, not by what
 * the sender chose to send.
 *
 * A declared length over the limit is still refused up front, before a byte is
 * read. Dependency-free so it can be tested with plain `Request` objects.
 */

export type LimitedBody = { ok: true; bytes: Uint8Array } | { ok: false; reason: 'too-large' };

export async function readBodyWithLimit(request: Request, maxBytes: number): Promise<LimitedBody> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, reason: 'too-large' };

  if (!request.body) return { ok: true, bytes: new Uint8Array(0) };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      // Stop the sender being read any further; nothing already buffered is kept.
      await reader.cancel().catch(() => undefined);
      return { ok: false, reason: 'too-large' };
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}
