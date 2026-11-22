import { NextResponse } from 'next/server';
import { z } from 'zod';
import { limitByIp } from '@/lib/rate-limit';
import { reportError } from '@/lib/report-error';
import { readBodyWithLimit } from '@/lib/read-limited-body';

/**
 * Receives errors caught by the browser's error boundaries.
 *
 * First-party and server-side, so the client carries no reporting SDK. Public
 * by necessity, so it is small: a hard size cap, a strict schema, a rate limit
 * per address, and it never echoes anything back. What it accepts is treated
 * as untrusted text and goes through the logger's redaction like everything
 * else.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 4_000;

const bodySchema = z.object({
  message: z.string().max(500),
  digest: z.string().max(100).optional(),
  path: z.string().max(200).optional(),
  boundary: z.enum(['route', 'global']).default('route'),
});

export async function POST(request: Request) {
  // A declared size over the cap is refused before anything is spent on it...
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BYTES) return new NextResponse(null, { status: 413 });

  if (!(await limitByIp('clientError')).ok) return new NextResponse(null, { status: 429 });

  // ...but a header is only a claim, and a chunked body makes none, so the cap
  // is enforced again on the bytes as they are read.
  const body = await readBodyWithLimit(request, MAX_BYTES);
  if (!body.ok) return new NextResponse(null, { status: 413 });
  const text = new TextDecoder().decode(body.bytes);

  let parsed;
  try {
    parsed = bodySchema.safeParse(JSON.parse(text));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const { message, digest, path, boundary } = parsed.data;
  reportError(new Error(message), {
    source: 'browser',
    boundary,
    // Path only: a query string can carry an email address.
    path: path?.split('?')[0],
    digest,
  });
  return new NextResponse(null, { status: 204 });
}
