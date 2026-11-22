import { NextResponse } from 'next/server';
import { log } from '@/lib/log';
import { adminFailure, checkAdminWrite } from '@/lib/admin-guard';
import { revalidateCatalogue } from '@/lib/revalidate-catalogue';
import { PRODUCT_IMAGE_LIMITS, sniffImage } from '@/lib/product-images';
import { addProductImage } from '@/lib/product-images-db';
import { readBodyWithLimit } from '@/lib/read-limited-body';

/**
 * Upload one photograph to a piece.
 *
 * A route handler rather than a server action so the file does not travel
 * through the action body limit, and one file per request so a failure names
 * the file that failed. Admin only — checked before the body is read — and the
 * type is decided from the file's own bytes, never from the name or the
 * `Content-Type` the browser attached.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const check = await checkAdminWrite('uploadProductImage');
  if (!check.ok) {
    return json({ error: adminFailure(check) }, check.reason === 'denied' ? 403 : 429);
  }

  // The multipart envelope adds a little to the file, hence the allowance.
  const limit = PRODUCT_IMAGE_LIMITS.maxBytes + 64 * 1024;
  const tooLarge = () =>
    json({ error: `Each photograph must be under ${PRODUCT_IMAGE_LIMITS.maxBytes / 1024 / 1024} MB.` }, 413);

  // A declared size over the limit is refused before a byte is read...
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > limit) return tooLarge();

  const { id } = await params;

  // ...but a header is only a claim, and a chunked upload makes none. The body is
  // counted as it arrives and the stream cancelled once it crosses the limit, so
  // `formData()` is never handed more than that to buffer.
  const body = await readBodyWithLimit(request, limit);
  if (!body.ok) return tooLarge();

  let form: FormData;
  try {
    form = await new Response(body.bytes as BodyInit, {
      headers: { 'content-type': request.headers.get('content-type') ?? '' },
    }).formData();
  } catch {
    return json({ error: 'Could not read the upload.' }, 400);
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return json({ error: 'Choose a photograph to upload.' }, 400);
  }
  if (file.size > PRODUCT_IMAGE_LIMITS.maxBytes) {
    return json({ error: `Each photograph must be under ${PRODUCT_IMAGE_LIMITS.maxBytes / 1024 / 1024} MB.` }, 413);
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const image = sniffImage(data);
  if (!image) {
    return json({ error: 'Only JPEG, PNG and WebP photographs are accepted.' }, 415);
  }

  const altRaw = form.get('alt');
  const alt = typeof altRaw === 'string' ? altRaw.replace(/\s+/g, ' ').trim().slice(0, PRODUCT_IMAGE_LIMITS.maxAltLength) : '';

  const result = await addProductImage({ productId: id, data, image, alt });
  if (!result.ok) {
    return result.error === 'limit'
      ? json({ error: `A piece can have at most ${PRODUCT_IMAGE_LIMITS.maxPerProduct} photographs.` }, 409)
      : json({ error: 'That piece does not exist.' }, 404);
  }

  log.info('admin.product_image_added', { admin: check.admin.id, product: id, bytes: data.byteLength });
  revalidateCatalogue(result);
  return json({ ok: true, id: result.id, url: result.url }, 201);
}
