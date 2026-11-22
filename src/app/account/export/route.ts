import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { buildAccountExport } from '@/lib/account-data';
import { log } from '@/lib/log';
import { limitByKey, tooManyRequests } from '@/lib/rate-limit';

/**
 * A copy of everything the store holds about the signed-in customer, as JSON.
 *
 * The only input is the session. There is no id, email or order number in the
 * request to change, so there is nothing to point at somebody else. The
 * response is never cached by a browser or a shared cache, and is sent as a
 * download so it is not rendered (or indexed) as a page.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: 'Please sign in.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  const limit = await limitByKey('accountExport', userId);
  if (!limit.ok) return tooManyRequests(limit);

  const data = await buildAccountExport(userId);
  if (!data) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  log.info('account.exported', { user: userId });
  return new NextResponse(JSON.stringify(data, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="my-data.json"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
