import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Serves a stored product photograph. Public, because the shop is.
 *
 * Only bytes that passed the upload check ever reach the table, and the response
 * is always an image type with `nosniff`, so nothing here can be turned into a
 * page. A photograph's bytes never change — replacing one creates a new row and
 * a new id — but a photograph can be *removed*, and a removed one must stop
 * being served. A year-long `immutable` lifetime meant a deleted photograph
 * stayed public in every browser and shared cache that had it, for up to a year,
 * with no way to recall it. So the lifetime is a day, then `must-revalidate`:
 * after that a cache has to ask, and the answer for a removed photograph is 404.
 *
 * Asking is cheap. The ETag is the id, so a revalidating cache is answered with a
 * 304 without the blob being read (or even without the row's data column being
 * touched), and an unchanged photograph is served from cache all day. The
 * optimiser behind `next/image` takes its lifetime from this header too, so
 * resized copies expire on the same clock.
 */

/** One day. How long a removed photograph can outlive its removal in a cache. */
const MAX_AGE_SECONDS = 24 * 60 * 60;

export const runtime = 'nodejs';

const ID = /^[a-z0-9]{20,32}$/;

const notFound = () =>
  new NextResponse('Not found', {
    status: 404,
    headers: { 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' },
  });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) return notFound();

  const meta = await prisma.productImage.findUnique({
    where: { id },
    select: { mimeType: true, size: true },
  });
  if (!meta) return notFound();

  const headers = {
    'Content-Type': meta.mimeType,
    'Cache-Control': `public, max-age=${MAX_AGE_SECONDS}, must-revalidate`,
    ETag: `"${id}"`,
    'X-Content-Type-Options': 'nosniff',
  };

  if (request.headers.get('if-none-match') === headers.ETag) {
    return new NextResponse(null, { status: 304, headers });
  }

  const row = await prisma.productImage.findUnique({ where: { id }, select: { data: true } });
  if (!row) return notFound();

  return new NextResponse(new Uint8Array(row.data), {
    headers: { ...headers, 'Content-Length': String(meta.size) },
  });
}
