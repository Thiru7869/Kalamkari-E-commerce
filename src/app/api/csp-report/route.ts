import { NextResponse } from 'next/server';
import { limitByIp } from '@/lib/rate-limit';
import { log } from '@/lib/log';
import { parseCspReports } from '@/lib/csp-report';
import { readBodyWithLimit } from '@/lib/read-limited-body';

/**
 * Receives Content-Security-Policy violation reports from browsers.
 *
 * The policy is report-only for now, so this stream is how we find out what an
 * enforcing policy would have broken before it is switched on. Public by
 * necessity (a browser posts it, with no credentials), so it is small: a hard
 * size cap, a rate limit per address, a strict parse that keeps only origins
 * and paths, and a bare 204 that echoes nothing.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 8_000;

export async function POST(request: Request) {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BYTES) return new NextResponse(null, { status: 413 });

  if (!(await limitByIp('cspReport')).ok) return new NextResponse(null, { status: 429 });

  const body = await readBodyWithLimit(request, MAX_BYTES);
  if (!body.ok) return new NextResponse(null, { status: 413 });

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(body.bytes));
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  for (const violation of parseCspReports(payload)) {
    log.warn('csp.violation', violation);
  }
  return new NextResponse(null, { status: 204 });
}
