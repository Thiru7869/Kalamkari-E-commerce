import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getWishlistIds } from '@/lib/cart';
import { productCardSelect } from '@/lib/queries';
import { cardToQuickView, quickViewDetailSelect, toQuickViewDetail } from '@/lib/quick-view';
import { limitByIp, tooManyRequests } from '@/lib/rate-limit';

/**
 * One piece, as the listing pages' quick view shows it. Read when a visitor
 * opens the window, so a grid does not carry every description. Public: it
 * returns only what the product page prints, only for a live piece, and whether
 * this visitor has saved it. Never
 * cached, so a piece that has just sold is not offered.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'no-store' } as const;
const SLUG = /^[a-z0-9-]{1,200}$/;

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const limit = await limitByIp('quickView');
  if (!limit.ok) return tooManyRequests(limit);

  const { slug } = await params;
  const row = SLUG.test(slug)
    ? await prisma.product.findFirst({
        where: { slug, status: 'ACTIVE' },
        select: { ...productCardSelect, ...quickViewDetailSelect },
      })
    : null;
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: HEADERS });

  const saved = (await getWishlistIds()).has(row.id);
  return NextResponse.json({ ...cardToQuickView(row), ...toQuickViewDetail(row), saved }, { headers: HEADERS });
}
