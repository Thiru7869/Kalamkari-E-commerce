import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkAdminWrite } from '@/lib/admin-guard';
import { getAuthSecret } from '@/lib/env';
import { log } from '@/lib/log';
import { toCsv } from '@/lib/csv';
import { signUnsubscribe } from '@/lib/unsubscribe-token';
import { absoluteUrl } from '@/lib/utils';

/**
 * Newsletter subscribers as CSV, for the person who sends the newsletter.
 *
 * The role check comes first and nothing is read until it passes. Anyone who is
 * not an administrator gets a bare 403, and the export is rate-limited like any
 * other admin write.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  const check = await checkAdminWrite('exportSubscribers');
  if (!check.ok) {
    return NextResponse.json(
      { error: check.reason === 'denied' ? 'Not authorised.' : 'Too many requests.' },
      { status: check.reason === 'denied' ? 403 : 429, headers: NO_STORE },
    );
  }

  const subscribers = await prisma.newsletterSubscriber.findMany({
    orderBy: { createdAt: 'asc' },
    select: { email: true, createdAt: true },
  });
  const secret = getAuthSecret();

  const csv = toCsv(
    ['email', 'subscribed_at', 'unsubscribe_url'],
    subscribers.map((s) => [
      s.email,
      s.createdAt.toISOString(),
      absoluteUrl(`/unsubscribe?t=${signUnsubscribe(s.email, secret)}`),
    ]),
  );

  log.info('admin.newsletter_exported', { admin: check.admin.id, rows: subscribers.length });
  return new NextResponse(csv, {
    headers: {
      ...NO_STORE,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="newsletter-subscribers.csv"',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
