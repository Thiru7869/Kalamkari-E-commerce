import { unstable_cache } from 'next/cache';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { CATALOGUE_TAG, HOME_CACHE_SECONDS } from '@/lib/catalogue-cache';
import { SectionHeader } from '@/components/layout/section-header';
import { RevealMark } from '@/components/motion/reveal-on-scroll';
import { Skeleton } from '@/components/ui/skeleton';
import { homeCategorySlides, homeShopByType } from '@/content/home';
import { cn, formatPrice } from '@/lib/utils';
import { PRICE_BANDS, type PriceBand } from '@/lib/price-bands';

/**
 * Pieces that can be bought today, per category slug. One grouped read,
 * shared across requests like the shelf (tag `catalogue`).
 */
const readCategoryCounts = unstable_cache(
  async (): Promise<Record<string, { count: number; from: number | null; telugu: string | null }>> => {
    const [rows, categories] = await Promise.all([
      prisma.product.groupBy({
        by: ['categoryId'],
        where: { status: 'ACTIVE', stock: { gt: 0 } },
        _count: { _all: true },
        _min: { price: true },
      }),
      prisma.category.findMany({ select: { id: true, slug: true, teluguName: true } }),
    ]);
    const stock = new Map(rows.map((r) => [r.categoryId, r]));
    return Object.fromEntries(
      categories.map((c) => {
        const r = stock.get(c.id);
        // Paise; `formatPrice` turns it into text at the card.
        return [c.slug, { count: r?._count._all ?? 0, from: r?._min.price ?? null, telugu: c.teluguName }];
      }),
    );
  },
  ['home-category-counts-v3'],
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
 * "Shop by type": the five kinds of cloth the store sells, each a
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
      <RevealMark>
      <ul className="snap-rail -mx-5 mt-7 gap-4 px-5 pb-2 md:mx-0 md:mt-8 md:grid md:grid-cols-3 md:gap-x-6 md:gap-y-8 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-5">
        {homeCategorySlides.map((t, i) => {
          const n = counts[t.id]?.count ?? 0;
          const from = counts[t.id]?.from ?? null;
          const telugu = counts[t.id]?.telugu;
          return (
            <li
              key={t.id}
              className="reveal-item w-[62%] shrink-0 sm:w-[40%] md:w-auto"
              style={{ '--i': i } as React.CSSProperties}
            >
              <Link
                href={t.href}
                className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
              >
                <div className="overflow-hidden rounded-xl bg-muted">
                  <div className="relative aspect-[3/4]">
                    <Image
                      src={t.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 20vw, (min-width: 768px) 30vw, 62vw"
                      className="object-cover transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.04]"
                    />
                  </div>
                </div>
                {telugu && (
                  <p lang="te" className="mt-3 font-telugu text-sm leading-normal text-primary">
                    {telugu}
                  </p>
                )}
                <h3
                  className={cn(
                    'font-display text-xl leading-tight transition-colors group-hover:text-primary',
                    telugu ? 'mt-0.5' : 'mt-3',
                  )}
                >
                  {t.title}
                </h3>
                <p className="tabular mt-1 text-sm font-medium text-foreground">
                  {n === 0 || from == null ? (
                    'None just now'
                  ) : (
                    <>
                      From {formatPrice(from)}
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        · {n} {n === 1 ? 'piece' : 'pieces'}
                      </span>
                    </>
                  )}
                </p>
                <p className="mt-1 text-sm leading-snug text-muted-foreground">{t.detail}</p>
              </Link>
            </li>
          );
        })}
      </ul>
      </RevealMark>

      {bands.length > 1 && (
        <RevealMark className="mt-8 border-t border-border pt-6 md:mt-10 md:flex md:items-center md:gap-8">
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
            {bands.map((band, i) => (
              <li key={band.id} className="reveal-item min-w-0" style={{ '--i': i } as React.CSSProperties}>
                <Link
                  href={bandHref(band)}
                  className="group flex min-h-[3.5rem] items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-2.5 transition duration-swift ease-swift hover:border-primary motion-safe:hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
        </RevealMark>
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
