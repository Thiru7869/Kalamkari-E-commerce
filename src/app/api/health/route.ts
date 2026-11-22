import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { log } from '@/lib/log';

/**
 * Liveness plus a database round trip, for an uptime monitor.
 *
 * 200 `{ ok: true }` when the app is up and Postgres answers; 503 otherwise.
 * It says nothing else (no versions, no counts, no host names, no error text)
 * because it is public and cheap to call. Never cached: a cached "ok" is worse
 * than no check.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const HEADERS = { 'Cache-Control': 'no-store' } as const;

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true }, { headers: HEADERS });
  } catch (error) {
    log.error('health.database_unreachable', { error });
    return NextResponse.json({ ok: false }, { status: 503, headers: HEADERS });
  }
}

// A monitor may use HEAD; answer it the same way without a body.
export async function HEAD() {
  const response = await GET();
  return new NextResponse(null, { status: response.status, headers: HEADERS });
}
