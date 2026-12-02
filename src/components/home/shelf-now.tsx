import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { CATALOGUE_TAG, HOME_CACHE_SECONDS } from '@/lib/catalogue-cache';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SectionHeader } from '@/components/layout/section-header';
import { RevealMark } from '@/components/motion/reveal-on-scroll';
import { Skeleton } from '@/components/ui/skeleton';
import { ShelfTabs } from './shelf-tabs';
import { ShelfShowcase, type ShowcasePiece } from './shelf-showcase';
import { primaryImage, toList } from '@/lib/serialize';
import { prisma } from '@/lib/prisma';
import { getCollectionProducts, getProducts } from '@/lib/queries';
import { homeShelf, homeShelfTabs, SHELF_UNDER_PRICE, type ShelfTabId } from '@/content/home';
import { cn } from '@/lib/utils';

/** Nine pieces a view: the 3 × 3 grid, and the large frame moving through them. */
export const SHELF_SIZE = 9;

const linkClass =
  'group/link inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline';

type ShelfView = {
  id: ShelfTabId;
  items: Awaited<ReturnType<typeof getProducts>>['items'];
  total: number;
};

/** What the quick view shows beyond the card: plain strings, for the JSON cache. */
type PieceDetail = {
  images: string[];
  description: string;
  dyes: string[];
  dimensions: string | null;
  motifs: string[];
};

/**
 * The shelf's four views, each a rule over what can be bought today — never a
 * hand-picked list, so they keep working as pieces sell and arrive:
 *
 * - **New arrivals** — every type, newest first (sarees alone were too few
 *   to fill the nine).
 * - **Most popular** — most often opened first (`sort: 'popular'`).
 * - **Under ₹15,000** — newest first, under `SHELF_UNDER_PRICE`.
 * - **Most hand-work** — most recorded `craftDays` first (`sort: 'craft'`).
 *
 * Signed work is left out of the pieces shown: it is the hero's carousel, so
 * it is not shown twice. Most popular leaves out what New arrivals shows. Each
 * view's count is its rule's full total, signed work included — the number its
 * "See all" page lists.
 */
// Shared across requests for a minute (tag `catalogue`, cleared by every write
// that changes stock or the catalogue). Product cards carry no Date fields, so
// the JSON round trip of the data cache returns the same shape.
const readShelfViews = unstable_cache(async (): Promise<{ views: ShelfView[]; inStock: number; details: Record<string, PieceDetail> }> => {
  const base = { inStockOnly: true, signed: false } as const;
  const rules: { id: ShelfTabId; filters: Parameters<typeof getProducts>[0] }[] = [
    { id: 'new', filters: { ...base, sort: 'newest' } },
    { id: 'popular', filters: { ...base, sort: 'popular' } },
    { id: 'under', filters: { ...base, maxPrice: SHELF_UNDER_PRICE, sort: 'newest' } },
    { id: 'work', filters: { ...base, sort: 'craft' } },
  ];

  const [all, ...totals] = await Promise.all([
    getProducts({ inStockOnly: true }),
    // The count is the rule as its "See all" page lists it, signed work
    // included, so the number on the tag is the number on the page it opens.
    ...rules.map((r) => getProducts({ ...r.filters, signed: undefined })),
  ]);

  // New arrivals and Most popular are ordinary browsing, so the second leaves
  // out what the first shows. Under ₹15,000 and Most hand-work are rules a
  // reader chose on purpose: they show the rule exactly, or "most hand-work"
  // would quietly start below the pieces that have the most.
  const shown = new Set<string>();
  const views: ShelfView[] = [];
  for (const [n, rule] of rules.entries()) {
    const exclusive = rule.id === 'new' || rule.id === 'popular';
    const page = await getProducts({ ...rule.filters, excludeIds: exclusive ? [...shown] : [] });
    const items = page.items.slice(0, SHELF_SIZE);
    if (exclusive) for (const p of items) shown.add(p.id);
    views.push({ id: rule.id, items, total: totals[n].total });
  }

  // One read for everything the quick view adds, for every piece shown.
  const ids = [...new Set(views.flatMap((v) => v.items.map((p) => p.id)))];
  const rows = await prisma.product.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      images: true,
      description: true,
      naturalDyes: true,
      dimensions: true,
      motifs: { select: { motif: { select: { name: true } } } },
    },
  });
  const details: Record<string, PieceDetail> = Object.fromEntries(
    rows.map((r) => [
      r.id,
      {
        images: toList(r.images).slice(0, 4),
        // The first paragraph; the product page has the rest.
        description: r.description.split(/\n\s*\n/)[0]?.trim() ?? '',
        dyes: toList(r.naturalDyes),
        dimensions: r.dimensions,
        motifs: r.motifs.map((m) => m.motif.name),
      },
    ]),
  );

  return { inStock: all.total, views, details };
}, ['home-shelf-views-v7'], { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] });

export const getShelfViews = cache(readShelfViews);

/**
 * "The pieces with the most recorded days…", completed with the range of the
 * pieces shown: only figures the product pages print.
 */
function workBlurb(view: ShelfView, base: string): string {
  const days = view.items.map((p) => p.craftDays ?? 0).filter((d) => d > 0);
  if (days.length < 2) return base;
  const most = Math.max(...days);
  const fewest = Math.min(...days);
  return most === fewest
    ? `${base.replace(/\.$/, '')}: ${most} days each.`
    : `${base.replace(/\.$/, '')}: from ${fewest} to ${most} days each.`;
}

/** Up to five pieces in the hero carousel. */
export const HERO_PIECES = 5;

/**
 * The hero's pieces: the store's best (signed) work, or — with fewer than two
 * of those on sale — the featured pieces. An empty list means the hero shows
 * the five categories instead. Cached per request, so the hero and the
 * sections that must not repeat its pieces read the same answer.
 */
const readHeroPieces = unstable_cache(async () => {
  const best = await getCollectionProducts('premium', undefined, HERO_PIECES);
  if (best.items.length >= 2) return { kind: 'best' as const, items: best.items };
  const featured = await getCollectionProducts('featured', undefined, HERO_PIECES);
  if (featured.items.length >= 2) return { kind: 'featured' as const, items: featured.items };
  return { kind: 'none' as const, items: [] };
}, ['home-hero-pieces'], { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] });

export const getHeroPieces = cache(readHeroPieces);

/**
 * "On the shelf now": two ways into what can be bought today, as a split
 * layout — the heading and the three views on the left, the chosen view's
 * pieces on the right (`ShelfTabs`).
 *
 * It opens on new sarees — quick to choose, the view most visitors want —
 * with the most popular pieces a tab away. Every view is the shop's own query with `inStockOnly`, so a sold piece
 * is never in it, and each ends on the page that lists the same pieces in
 * full. A view with nothing in it is left out rather than shown empty.
 */
export async function ShelfNow() {
  const { views, inStock, details } = await getShelfViews();
  const shown = views.filter((v) => v.items.length > 0);

  if (shown.length > 0) {
    const allLink =
      inStock > 0 ? (
        // The two ways out of the section, quieter than the chosen view's own
        // link above them and set on one line.
        <div className="flex flex-wrap items-center gap-x-6">
          {/* The signed work, a door the home page otherwise only had in the menu. */}
          <Link href="/collections/premium" className={cn(linkClass, 'text-foreground hover:text-primary')}>
            Best works
            <ArrowRight
              className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      ) : null;

    return (
      <ShelfTabs
        header={
          <RevealMark>
            <p className="eyebrow kalam-fade">{homeShelf.eyebrow}</p>
            <h2 id="shelf-heading" className="kalam-heading mt-2 text-display-md">
              <span className="kalam-heading-text">{homeShelf.heading}</span>
            </h2>
            {/* The first thing a short window gives up, so the view still fits. */}
            <p className="kalam-fade mt-2 text-body-base text-muted-foreground [@media(max-height:820px)]:hidden">
              {homeShelf.lead}
            </p>
          </RevealMark>
        }
        footer={allLink}
        tabs={shown.map((v) => {
          const copy = homeShelfTabs.find((t) => t.id === v.id);
          return {
            id: v.id,
            label: copy?.label ?? v.id,
            blurb: v.id === 'work' ? workBlurb(v, copy?.blurb ?? '') : (copy?.blurb ?? ''),
            link: copy?.link ?? { label: 'See the shop', href: '/shop' },
            // "39" on every tag says nothing when every view draws on the
            // whole shelf; a number appears only where the view narrows it.
            count: v.total < inStock ? v.total : null,
          };
        })}
        panels={shown.map((view, n) => (
          <ShelfPanel
            key={view.id}
            view={view}
            details={details}
            // Only the view open on arrival gets the scroll-in reveal.
            reveal={n === 0}
          />
        ))}
      />
    );
  }

  return (
    <>
      <SectionHeader eyebrow={homeShelf.eyebrow} title={homeShelf.heading} id="shelf-heading" reveal />
      {(
        <div className="mt-8 rounded-sm border border-dashed border-border px-6 py-10 text-center">
          <p className="font-display text-xl">{homeShelf.empty.heading}</p>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
            {homeShelf.empty.body}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-x-6">
            <Link href="/archive" className={linkClass}>
              See the archive
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * One view's pieces: the phone rail and four-up tablet grid, three across
 * beside the views from `lg` and four from `xl`. On a phone and tablet the
 * view's own link follows the cards; from `lg` it is in the left column.
 */
function ShelfPanel({
  view,
  details,
  reveal,
}: {
  view: ShelfView;
  details: Record<string, PieceDetail>;
  reveal: boolean;
}) {
  const pieces: ShowcasePiece[] = view.items.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    image: primaryImage(p.images),
    category: p.category?.name ?? null,
    artisan: p.artisan,
    craftDays: p.craftDays,
    summary: p.summary,
    stock: p.stock,
    fabric: p.fabric?.name ?? null,
    rating: p.ratingCount > 0 ? { average: p.ratingSum / p.ratingCount, count: p.ratingCount } : null,
    images: details[p.id]?.images.length ? details[p.id].images : [primaryImage(p.images)],
    description: details[p.id]?.description ?? '',
    dyes: details[p.id]?.dyes ?? [],
    dimensions: details[p.id]?.dimensions ?? null,
    motifs: details[p.id]?.motifs ?? [],
  }));
  return (
    // Only the view open on arrival gets the scroll-in reveal; switching tabs
    // must not replay it.
    reveal ? (
      <RevealMark>
        <ShelfShowcase pieces={pieces} />
      </RevealMark>
    ) : (
      <ShelfShowcase pieces={pieces} />
    )
  );
}

/** Same footprint as the shelf, so nothing below it moves when it arrives. */
export function ShelfNowSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading pieces">
      <Skeleton warm className="h-4 w-28" />
      <Skeleton warm className="mt-4 h-9 w-64 max-w-full" />
      <Skeleton warm className="mt-4 h-5 w-full max-w-xl" />
      <div className="mt-7 flex gap-2">
        {homeShelfTabs.map((t) => (
          <Skeleton warm key={t.id} className="h-9 w-32" />
        ))}
      </div>
      <div className="mt-10 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
        <Skeleton warm className="aspect-square sm:aspect-[4/3] lg:aspect-auto" />
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-5">
          {Array.from({ length: SHELF_SIZE }, (_, i) => (
            <Skeleton warm key={i} className={cn('aspect-square w-full sm:aspect-[4/3]', i >= 4 && 'max-sm:hidden')} />
          ))}
        </div>
      </div>
    </div>
  );
}
