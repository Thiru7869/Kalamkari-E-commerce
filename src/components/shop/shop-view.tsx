import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RecentlyViewed } from '@/components/shop/recently-viewed';
import { ShopRegisters, SHOP_PAGE_SIZE } from '@/components/shop/shop-registers';
import { QuickViewList } from '@/components/shop/quick-view-list';
import { KalamBorder } from '@/components/motion/kalam-border';
import { ShopFilters } from '@/components/shop/shop-filters';
import { AppliedFilters } from '@/components/shop/applied-filters';
import { ShopSort } from '@/components/shop/shop-sort';
import { Pagination } from '@/components/shop/pagination';
import { ScrollRail, ShopSubnav } from '@/components/shop/shop-subnav';
import { activeBand, bandsInScope } from '@/lib/price-bands';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import {
  getProducts,
  getCategoryBySlug,
  getFilterOptions,
  collections,
  isCollection,
} from '@/lib/queries';
import { getWishlistIds } from '@/lib/cart';
import { absoluteUrl, cn, formatPrice } from '@/lib/utils';
import { site } from '@/content/site';

export type ShopSearchParams = Record<string, string | string[] | undefined>;

/** Query params arrive as string | string[] | undefined; normalise once. */
function asArray(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : value.split(',').filter(Boolean);
}

function asNumber(value: string | string[] | undefined): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * The same listing with one change applied. Every other filter is kept and
 * the page is dropped, because the result is a different list. Repeated
 * values stay repeated params (`?dye=a&dye=b`), the shape the filter panel and
 * the applied-filter chips read.
 */
function shopHref(
  basePath: string,
  sp: ShopSearchParams,
  change: (params: URLSearchParams) => void,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (key === 'page' || value === undefined) continue;
    for (const v of asArray(value)) params.append(key, v);
  }
  change(params);
  const query = params.toString();
  return `${basePath}${query ? `?${query}` : ''}#pieces`;
}

/** Add `value` to a repeated param, or take it away if it is there. */
function toggleValue(params: URLSearchParams, key: string, value: string) {
  const current = params.getAll(key);
  params.delete(key);
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  for (const v of next) params.append(key, v);
}

const railHeadingClass =
  'font-inscription text-xs uppercase tracking-[0.18em] text-muted-foreground';

const quickLinkClass =
  'inline-flex min-h-[2.75rem] items-center text-sm font-medium text-primary underline-offset-4 hover:underline';

const quickLinks = [
  { label: 'Featured sarees', href: '/collections/featured-sarees' },
  { label: 'Best works', href: '/collections/premium' },
  { label: 'Sold archive', href: '/archive' },
];

/**
 * The shop: `/shop` and the category pages at `/shop/<category>`. The home page at `/` is a separate, editorial page.
 *
 * It lists what can be bought. Sold pieces are not in this grid — they live in
 * the archive at `/archive`, so a card here is always something a visitor can
 * act on. The sold archive and the premium collection are
 * linked from the header block below rather than mixed into the run of pieces.
 */
export async function ShopView({
  categorySlug,
  searchParams: sp,
}: {
  categorySlug?: string;
  searchParams: ShopSearchParams;
}) {
  const activeCategory = categorySlug ? await getCategoryBySlug(categorySlug) : null;
  if (categorySlug && !activeCategory) notFound();

  const collectionKey =
    typeof sp.collection === 'string' && isCollection(sp.collection) ? sp.collection : undefined;
  const activeCollection = collectionKey ? collections[collectionKey] : null;

  const filters = {
    category: categorySlug,
    collection: collectionKey,
    // Always: the sold ones are in the archive, not here.
    inStockOnly: true,
    fabrics: asArray(sp.fabric),
    motifs: asArray(sp.motif),
    dyes: asArray(sp.dye),
    minPrice: asNumber(sp.min),
    maxPrice: asNumber(sp.max),
    sort: typeof sp.sort === 'string' ? sp.sort : undefined,
    q: typeof sp.q === 'string' ? sp.q : undefined,
    page: asNumber(sp.page) ?? 1,
    // Four registers of five: see `ShopRegisters`.
    take: SHOP_PAGE_SIZE,
  };

  const [{ items, total, page, pageCount }, options, wishlistIds] = await Promise.all([
    getProducts(filters),
    getFilterOptions(categorySlug),
    getWishlistIds(),
  ]);

  const priceBands = bandsInScope(options.minPrice, options.maxPrice);
  const currentBand = activeBand(filters.minPrice, filters.maxPrice);

  const basePath = categorySlug ? `/shop/${categorySlug}` : '/shop';
  const from = (page - 1) * SHOP_PAGE_SIZE + 1;
  const to = Math.min(page * SHOP_PAGE_SIZE, total);

  const heading = activeCollection
    ? activeCollection.title
    : activeCategory
      ? activeCategory.name
      : 'Everything in the store';

  const lede = activeCollection
    ? activeCollection.blurb
    : activeCategory
      ? activeCategory.description
      : 'Every piece here is finished and ready to send. Each was drawn once, by hand, in natural dyes — when it sells, it is gone.';

  return (
    <>
      {/*
        The header: on the left what this is and the terms of buying; on the
        right the two questions a buyer asks first, each answered in one tap —
        which colour, and how much. Kept short so the first register of pieces
        starts on the first screen.
      */}
      <header className="bg-cotton-100 dark:bg-card">
        <div className="container pb-5 pt-4 md:pb-7 md:pt-6">
          {/* On a phone the "Everything" tag in the bar is the way back up. */}
          <Breadcrumbs
            className="max-sm:hidden"
            trail={
              activeCategory
                ? [{ label: 'Shop', href: '/shop' }, { label: activeCategory.name }]
                : [{ label: 'Shop' }]
            }
          />

          <div className="grid gap-5 sm:mt-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-end lg:gap-12">
            <div className="min-w-0">
              <p className="eyebrow max-sm:hidden">{activeCollection ? 'Collection' : 'The painted register'}</p>
              <h1 className="text-[1.75rem] leading-tight sm:mt-2 sm:text-display-md">
                {heading}
                {!activeCollection && activeCategory?.teluguName && (
                  <span className="ml-3 font-telugu text-2xl text-muted-foreground">
                    {activeCategory.teluguName}
                  </span>
                )}
              </h1>
              <p className="mt-2 line-clamp-2 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground sm:line-clamp-3 sm:text-base">
                {lede}
              </p>

              {/* The terms of buying, and the store's other shelves, on one line. */}
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
                <p className="text-sm text-foreground sm:hidden">
                  <span className="tabular font-medium">{total}</span> {total === 1 ? 'piece' : 'pieces'} ·
                  one of each · free shipping above {formatPrice(site.shipping.freeAbove)}
                </p>
                <ul className="flex flex-wrap gap-2 text-sm max-sm:hidden" aria-label="Buying here">
                  <li className="swing-tag">
                    <span className="tabular font-medium">{total}</span>&nbsp;
                    {total === 1 ? 'piece' : 'pieces'} ready to send
                  </li>
                  <li className="swing-tag">One of each</li>
                  <li className="swing-tag">Free shipping above {formatPrice(site.shipping.freeAbove)}</li>
                </ul>
                {activeCollection ? (
                  <Link href={basePath} className={quickLinkClass}>
                    ← Back to everything in the store
                  </Link>
                ) : (
                  <ul className="flex gap-x-5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap" aria-label="Also in the store">
                    {quickLinks.map((l) => (
                      <li key={l.href} className="shrink-0">
                        <Link href={l.href} className={quickLinkClass}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
              {options.dyes.length > 1 && (
                <div className="min-w-0">
                  <p className={railHeadingClass}>Shop by dye</p>
                  <ScrollRail label="Shop by dye" noun="dyes" ground="from-cotton-100 dark:from-card">
                    <ul className="snap-rail mt-2 gap-0.5 pb-1 md:flex-wrap md:gap-x-1">
                      {options.dyes.map((dye) => {
                        const on = filters.dyes.includes(dye.slug);
                        return (
                          <li key={dye.slug} className="shrink-0">
                            <Link
                              href={shopHref(basePath, sp, (p) => toggleValue(p, 'dye', dye.slug))}
                              aria-current={on ? 'true' : undefined}
                              scroll={false}
                              className="group relative flex w-[3.75rem] flex-col items-center gap-1.5 rounded-sm px-0.5 py-1.5 sm:w-[4.25rem] sm:px-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'dye-pot block h-9 w-9 rounded-full sm:h-10 sm:w-10 transition-transform motion-safe:group-hover:-translate-y-0.5',
                                  on
                                    ? 'ring-2 ring-primary ring-offset-2 ring-offset-cotton-100 dark:ring-offset-card'
                                    : // Stronger in dark mode, or the kasim black pot vanishes into the ground.
                                      'ring-1 ring-foreground/15 dark:ring-foreground/40',
                                )}
                                style={{ backgroundColor: dye.hex ?? undefined }}
                              />
                              <span
                                className={cn(
                                  'text-xs leading-tight',
                                  on
                                    ? 'font-semibold text-foreground'
                                    : 'text-muted-foreground group-hover:text-foreground',
                                )}
                              >
                                {dye.name}
                                {on && <span className="sr-only"> (selected — choose again to remove)</span>}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </ScrollRail>
                </div>
              )}

              {priceBands.length > 1 && (
                <div className="min-w-0">
                  <p className={railHeadingClass}>Shop by price</p>
                  <ScrollRail label="Shop by price" noun="prices" ground="from-cotton-100 dark:from-card">
                    <ul className="snap-rail mt-2 gap-1.5 pb-1 md:flex-wrap md:gap-x-1.5">
                      {priceBands.map((band) => {
                        const on = currentBand?.id === band.id;
                        return (
                          <li key={band.id} className="shrink-0">
                            <Link
                              href={shopHref(basePath, sp, (p) => {
                                p.delete('min');
                                p.delete('max');
                                if (on) return;
                                if (band.min != null) p.set('min', String(band.min));
                                if (band.max != null) p.set('max', String(band.max));
                              })}
                              aria-current={on ? 'true' : undefined}
                              scroll={false}
                              className="relative inline-flex rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            >
                              <span className="tag-chip tabular" data-active={on ? 'true' : undefined}>
                                {band.label}
                              </span>
                              {on && <span className="sr-only"> (selected — choose again to remove)</span>}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </ScrollRail>
                </div>
              )}
            </div>
          </div>
        </div>
        <KalamBorder />
      </header>

      <div className="container pb-16 pt-2 md:pb-20 md:pt-5">
        <div>
          <ShopSubnav
            basePath={basePath}
            activeCategory={categorySlug}
            filterSlot={
              <ShopFilters
                options={options}
                basePath={basePath}
                selected={{
                  fabrics: filters.fabrics,
                  motifs: filters.motifs,
                  dyes: filters.dyes,
                }}
                price={{ min: filters.minPrice, max: filters.maxPrice }}
              />
            }
            /* Keyed: these are built here, on the server, and rendered side by
               side by the client `ShopSubnav`, where React checks them as a list. */
            sortSlot={<ShopSort key="sort" current={filters.sort} />}
            appliedSlot={
              <AppliedFilters
                key="applied"
                basePath={basePath}
                fabrics={options.fabrics}
                motifs={options.motifs}
                dyes={options.dyes}
                className="order-4 min-w-0 basis-full px-5 pt-2 md:px-0 lg:order-none lg:pt-1"
              />
            }
            countSlot={
              <p key="count" className="whitespace-nowrap text-sm text-muted-foreground" role="status" aria-live="polite">
                {total === 0 ? (
                  'No pieces match these filters'
                ) : (
                  <>
                    <span className="max-sm:hidden">Showing </span>
                    <span className="tabular">{from}</span>&ndash;
                    <span className="tabular">{to}</span> of{' '}
                    <span className="tabular">{total}</span>
                    <span className="max-sm:sr-only"> {total === 1 ? 'piece' : 'pieces'}</span>
                  </>
                )}
              </p>
            }
          />


          {items.length > 0 ? (
            <>
              {/* `id` and `scroll-mt`: the anchor the "choose by cloth" links
                  jump to; the offset clears the sticky header. */}
              <div id="pieces" className="scroll-mt-28 pt-6 md:scroll-mt-32">
                <h2 className="sr-only">Pieces available</h2>
                <QuickViewList products={items}>
                  <ShopRegisters items={items} wishlistIds={wishlistIds} firstNumber={from} />
                </QuickViewList>
              </div>
              <Pagination page={page} pageCount={pageCount} />
            </>
          ) : (
            <div className="py-20 text-center">
              <h2 className="font-display text-display-sm">Nothing matches that combination</h2>
              <p className="mx-auto mt-3 max-w-md text-muted-foreground">
                The store holds a small number of pieces at any time, because each one takes weeks.
                Try widening the filters, or look in the{' '}
                <Link href="/archive" className="text-primary underline underline-offset-4">
                  sold archive
                </Link>
                .
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href={basePath}
                  className="inline-flex h-11 items-center justify-center rounded-sm bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-chay-700"
                >
                  Clear all filters
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Below the grid: a way back, not a way in. */}
      <Suspense fallback={null}>
        <RecentlyViewed />
      </Suspense>

      {/* The current page of results, as structured data (visible page only). */}
      {items.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'ItemList',
              name: activeCollection
                ? activeCollection.title
                : (activeCategory?.name ?? 'The store'),
              numberOfItems: items.length,
              itemListElement: items.map((product, i) => ({
                '@type': 'ListItem',
                position: from + i,
                url: absoluteUrl(`/product/${product.slug}`),
                name: product.name,
              })),
            }),
          }}
        />
      )}
    </>
  );
}
