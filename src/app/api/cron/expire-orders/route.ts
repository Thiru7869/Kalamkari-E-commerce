import { NextResponse } from 'next/server';
import { expireUnpaidOrders } from '@/lib/order-expiry';
import { log } from '@/lib/log';
import { cronAuthorised } from '@/lib/cron-auth';

/**
 * The scheduled job that releases unpaid online orders (`order-expiry.ts`).
 *
 * Vercel Cron calls this with `Authorization: Bearer <CRON_SECRET>`. Without a
 * secret configured it refuses every call, so an unset variable cannot leave it
 * open. The comparison is over fixed-length digests, in constant time. The
 * response carries counts only, never order numbers or customer details.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Each candidate may wait on one Razorpay lookup; a batch is at most 50.
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronAuthorised(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  const summary = await expireUnpaidOrders();
  log.info('cron.expire_orders', {
    examined: summary.examined,
    released: summary.released.length,
    kept: summary.kept.length,
  });
  return NextResponse.json(
    { ok: true, examined: summary.examined, released: summary.released.length, kept: summary.kept.length },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
