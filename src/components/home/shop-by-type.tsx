import { unstable_cache } from 'next/cache';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { CATALOGUE_TAG, HOME_CACHE_SECONDS } from '@/lib/catalogue-cache';
import { SectionHeader } from '@/components/layout/section-header';
import { KalamFrame } from '@/components/motion/kalam-border';
import { Skeleton } from '@/components/ui/skeleton';
import { homeCategorySlides, homeShopByType } from '@/content/home';
import { formatPrice } from '@/lib/utils';
import { PRICE_BANDS, type PriceBand } from '@/lib/price-bands';

/**
 * Pieces that can be bought today, per category slug. One grouped read,
 * shared across requests like the shelf (tag `catalogue`).
 */
const readCategoryCounts = unstable_cache(
  async (): Promise<Record<string, { count: number; from: number | null }>> => {
    const [rows, categories] = await Promise.all([
      prisma.product.groupBy({
        by: ['categoryId'],
        where: { status: 'ACTIVE', stock: { gt: 0 } },
        _count: { _all: true },
        _min: { price: true },
      }),
      prisma.category.findMany({ select: { id: true, slug: true } }),
    ]);
    const slugOf = new Map(categories.map((c) => [c.id, c.slug]));
    const out: Record<string, { count: number; from: number | null }> = {};
    for (const r of rows) {
      const slug = slugOf.get(r.categoryId);
      // Paise; `formatPrice` turns it into text at the card.
      if (slug) out[slug] = { count: r._count._all, from: r._min.price };
    }
    return out;
  },
  ['home-category-counts-v2'],
  { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] },
);

/**
 * How many pieces on sale today fall in each price band. One read of the
 * prices (a one-of-one catalogue is tens of rows), shared like the counts
 * above. Paise in, counts out.
 */
const readBandCounts = unstable_cache(
  async (): Promise<Record<string, number>> => {
    const rows = await prisma.product.findMany({
      where: { status: 'ACTIVE', stock: { gt: 0 } },
      select: { price: true },
    });
    const out: Record<string, number> = {};
    for (const band of PRICE_BANDS) {
      out[band.id] = rows.filter(
        (r) => r.price >= (band.min ?? 0) && r.price <= (band.max ?? Number.MAX_SAFE_INTEGER),
      ).length;
    }
    return out;
  },
  ['home-price-band-counts'],
  { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] },
);

function bandHref(band: PriceBand): string {
  const params = new URLSearchParams();
  if (band.min != null) params.set('min', String(band.min));
  if (band.max != null) params.set('max', String(band.max));
  return `/shop?${params}#pieces`;
}

/**
 * "Shop by type": the five kinds of cloth the store sells, each a framed
 * photograph with the live count of pieces available. The slide ids in
 * `homeCategorySlides` are the category slugs, so the count and the link
 * can never point at different things. Under the tiles, the other first
 * question a buyer has — what it costs — as the shop's own price bands, each
 * with its live count; a band with nothing on sale is left out.
 */
export async function ShopByType() {
  const [counts, bandCounts] = await Promise.all([readCategoryCounts(), readBandCounts()]);
  const bands = PRICE_BANDS.filter((b) => (bandCounts[b.id] ?? 0) > 0);

  return (
    <>
      <SectionHeader
        reveal
        id="types-heading"
        eyebrow={homeShopByType.eyebrow}
        title={homeShopByType.heading}
        action={{ label: 'Shop everything', href: '/shop' }}
      />
      {/* A swipeable row on a phone, the next tile showing at the edge so it
          reads as more; a grid from `md`. Stacked two-up it was 1,444px of a
          phone's home page. */}
      <ul className="snap-rail -mx-5 mt-7 gap-4 px-5 pb-2 md:mx-0 md:mt-8 md:grid md:grid-cols-3 md:gap-x-6 md:gap-y-8 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-5">
        {homeCategorySlides.map((t) => {
          const n = counts[t.id]?.count ?? 0;
          const from = counts[t.id]?.from ?? null;
          return (
            <li key={t.id} className="w-[62%] shrink-0 sm:w-[40%] md:w-auto">
              <Link
                href={t.href}
                className="group block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
              >
                <KalamFrame className="overflow-hidden rounded-sm bg-muted">
                  <div className="relative aspect-[3/4]">
                    <Image
                      src={t.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 20vw, (min-width: 768px) 30vw, 62vw"
                      className="object-cover transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.04]"
                    />
                  </div>
                </KalamFrame>
                <div className="mt-3 flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-xl leading-tight transition-colors group-hover:text-primary">
                    {t.title}
                  </h3>
                  <span className="tabular shrink-0 text-sm text-muted-foreground">
                    {n === 0 ? 'None just now' : `${n} ${n === 1 ? 'piece' : 'pieces'}`}
                  </span>
                </div>
                {from != null && n > 0 && (
                  <p className="tabular mt-1 text-sm font-medium text-foreground">
                    From {formatPrice(from)}
                  </p>
                )}
                <p className="mt-1 text-sm leading-snug text-muted-foreground">{t.detail}</p>
                <span className="mt-2 inline-flex min-h-[2.25rem] items-center gap-1.5 text-sm font-medium text-primary">
                  {t.cta}
                  <ArrowRight
                    className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {bands.length > 1 && (
        <div className="mt-8 rounded-sm border border-border bg-cotton-100 p-4 dark:bg-card sm:p-5 md:mt-10 md:flex md:items-center md:gap-8">
          <h3 className="shrink-0 font-display text-lg leading-tight md:w-40">
            Or by price
            <span className="mt-0.5 block font-sans text-xs font-normal text-muted-foreground">
              What is on sale now
            </span>
          </h3>
          <ul
            className="mt-3 grid grid-cols-2 gap-2 sm:gap-3 md:mt-0 md:flex-1 lg:grid-cols-4"
            aria-label="Price ranges"
          >
            {bands.map((band) => (
              <li key={band.id} className="min-w-0">
                <Link
                  href={bandHref(band)}
                  className="group flex min-h-[3.5rem] items-center justify-between gap-3 rounded-sm border border-border bg-background px-4 py-2.5 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <span className="min-w-0">
                    <span className="tabular block text-sm font-semibold leading-snug transition-colors group-hover:text-primary">
                      {band.label}
                    </span>
                    <span className="tabular block text-xs text-muted-foreground">
                      {bandCounts[band.id]} {bandCounts[band.id] === 1 ? 'piece' : 'pieces'}
                    </span>
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-primary transition-transform motion-safe:group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function ShopByTypeSkeleton() {
  return (
    <>
      <Skeleton className="h-8 w-56" />
      <div className="mt-8 flex gap-4 overflow-hidden md:grid md:grid-cols-3 md:gap-6 lg:grid-cols-5">
        {homeCategorySlides.map((t) => (
          <Skeleton key={t.id} className="aspect-[3/4] w-[62%] shrink-0 sm:w-[40%] md:w-auto" />
        ))}
      </div>
    </>
  );
}
