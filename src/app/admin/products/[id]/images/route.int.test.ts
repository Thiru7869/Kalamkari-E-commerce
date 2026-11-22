import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeProduct, makeUser } from '@/test/fixtures';
import { POST as uploadRoute } from '@/app/admin/products/[id]/images/route';
import { PRODUCT_IMAGE_LIMITS } from '@/lib/product-images';

/**
 * The upload route's size protection, driven with bodies that carry no
 * Content-Length — what a chunked request looks like — because a limit that
 * trusts the header only protects against honest senders.
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAD0lEQVR4nGP8z8DwnwEIGAEAGQcCAFpl1nQAAAAASUVORK5CYII=',
  'base64',
);

async function asAdmin() {
  const admin = await makeUser('ADMIN');
  testState.session = { user: { id: admin.id, role: 'ADMIN' } };
}

/** A multipart upload of `file`, as bytes plus the Content-Type that names its boundary. */
async function multipart(file: Uint8Array, name = 'photo.png', type = 'image/png') {
  const form = new FormData();
  form.set('file', new File([file as BlobPart], name, { type }));
  const response = new Response(form);
  return { bytes: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type')! };
}

/** The body as a stream of `chunk`-byte pieces, with no Content-Length, counting how much was read. */
function chunked(bytes: Uint8Array, contentType: string, chunk = 64 * 1024) {
  const state = { pulled: 0, cancelled: false };
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.byteLength) return controller.close();
      state.pulled += 1;
      controller.enqueue(bytes.subarray(offset, offset + chunk));
      offset += chunk;
    },
    cancel() {
      state.cancelled = true;
    },
  });
  const request = (id: string) =>
    new Request(`http://localhost/admin/products/${id}/images`, {
      method: 'POST',
      body,
      headers: { 'content-type': contentType },
      duplex: 'half',
    } as RequestInit);
  return { request, state };
}

const send = (request: Request, id: string) => uploadRoute(request, { params: Promise.resolve({ id }) });
const photos = (productId: string) => prisma.productImage.count({ where: { productId } });

describe('product image upload: body size', () => {
  it('stores a normal photograph that arrives without a Content-Length', async () => {
    const piece = await makeProduct();
    await asAdmin();
    const { bytes, contentType } = await multipart(PNG);
    const { request } = chunked(bytes, contentType);
    expect(request(piece.id).headers.get('content-length')).toBeNull();

    const response = await send(request(piece.id), piece.id);
    expect(response.status).toBe(201);
    expect(await photos(piece.id)).toBe(1);
  });

  it('refuses an oversized body with no Content-Length, stops reading it, and stores nothing', async () => {
    const piece = await makeProduct();
    await asAdmin();
    const huge = new Uint8Array(PRODUCT_IMAGE_LIMITS.maxBytes * 4); // 16 MB
    huge.set(PNG);
    const { bytes, contentType } = await multipart(huge);
    const { request, state } = chunked(bytes, contentType);

    const response = await send(request(piece.id), piece.id);
    expect(response.status).toBe(413);
    expect(await photos(piece.id)).toBe(0);

    // It was cut off by the limit, not read to the end.
    const totalChunks = Math.ceil(bytes.byteLength / (64 * 1024));
    expect(state.cancelled).toBe(true);
    expect(state.pulled).toBeLessThan(totalChunks / 2);
  });

  it('refuses a body just over the limit and accepts one just under it', async () => {
    const piece = await makeProduct();
    await asAdmin();
    const pad = (n: number) => {
      const bytes = new Uint8Array(n);
      bytes.set(PNG);
      return bytes;
    };

    const over = await multipart(pad(PRODUCT_IMAGE_LIMITS.maxBytes + 1));
    expect((await send(chunked(over.bytes, over.contentType).request(piece.id), piece.id)).status).toBe(413);

    const under = await multipart(pad(PRODUCT_IMAGE_LIMITS.maxBytes - 1024));
    expect((await send(chunked(under.bytes, under.contentType).request(piece.id), piece.id)).status).toBe(201);
    expect(await photos(piece.id)).toBe(1);
  });

  it('refuses a declared oversize before reading the body', async () => {
    const piece = await makeProduct();
    await asAdmin();
    const { bytes, contentType } = await multipart(PNG);
    const { request, state } = chunked(bytes, contentType);
    const lying = new Request(`http://localhost/admin/products/${piece.id}/images`, {
      method: 'POST',
      body: request(piece.id).body,
      headers: { 'content-type': contentType, 'content-length': String(PRODUCT_IMAGE_LIMITS.maxBytes * 2) },
      duplex: 'half',
    } as RequestInit);
    expect((await send(lying, piece.id)).status).toBe(413);
    expect(state.cancelled).toBe(false);
    expect(await photos(piece.id)).toBe(0);
  });

  it('keeps the checks that were already there: admin only, and the bytes decide the type', async () => {
    const piece = await makeProduct();
    const { bytes, contentType } = await multipart(PNG);

    testState.session = null;
    expect((await send(chunked(bytes, contentType).request(piece.id), piece.id)).status).toBe(403);
    const customer = await makeUser('CUSTOMER');
    testState.session = { user: { id: customer.id, role: 'CUSTOMER' } };
    expect((await send(chunked(bytes, contentType).request(piece.id), piece.id)).status).toBe(403);

    await asAdmin();
    const html = await multipart(new TextEncoder().encode('<html><script>1</script></html>'), 'x.png', 'image/png');
    expect((await send(chunked(html.bytes, html.contentType).request(piece.id), piece.id)).status).toBe(415);
    expect(await photos(piece.id)).toBe(0);
  });

  it('answers a body that is not multipart with 400, not a crash', async () => {
    const piece = await makeProduct();
    await asAdmin();
    const request = new Request(`http://localhost/admin/products/${piece.id}/images`, {
      method: 'POST',
      body: 'plain text',
      headers: { 'content-type': 'text/plain' },
    });
    expect((await send(request, piece.id)).status).toBe(400);
  });
});
