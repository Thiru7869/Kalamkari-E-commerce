import { unstable_cache } from 'next/cache';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CATALOGUE_TAG, HOME_CACHE_SECONDS } from '@/lib/catalogue-cache';
import { getProducts, getTypeDyes } from '@/lib/queries';
import { prisma } from '@/lib/prisma';
import { primaryImage } from '@/lib/serialize';
import { homeCraft } from '@/content/home';
import { colourDyeSlug, colourStories } from '@/content/process';
import { ColourExplorer, type ExplorerColour, type ExplorerPiece } from '@/components/home/colour-explorer';

/** Pieces shown beside each colour's story. */
const PIECES_PER_COLOUR = 3;

/**
 * A few pieces on sale in each dye, newest first, for the explorer. Plain
 * strings and numbers only, so the data cache's JSON round trip is lossless.
 */
const readColourPieces = unstable_cache(
  async (slugs: string[]): Promise<Record<string, ExplorerPiece[]>> => {
    const pages = await Promise.all(
      slugs.map((slug) => getProducts({ dyes: [slug], inStockOnly: true, sort: 'newest', take: 24 })),
    );
    // Most pieces carry several dyes, so the newest three are often the same
    // three under every colour. Prefer pieces no earlier colour has shown;
    // fall back to repeats only where a dye has too few pieces of its own.
    const used = new Set<string>();
    const out: Record<string, ExplorerPiece[]> = {};
    slugs.forEach((slug, i) => {
      const items = pages[i].items;
      const fresh = items.filter((p) => !used.has(p.id));
      const picked = [...fresh, ...items.filter((p) => used.has(p.id))].slice(0, PIECES_PER_COLOUR);
      for (const p of picked) used.add(p.id);
      out[slug] = picked.map((p) => ({
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: primaryImage(p.images),
      }));
    });
    return out;
  },
  ['home-colour-pieces-v2'],
  { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] },
);

/**
 * The lowest and highest price on sale in each dye, in paise, for the line
 * above "See all". One read of the dye index; cached with the catalogue.
 */
const readDyePriceRanges = unstable_cache(
  async (slugs: string[]): Promise<Record<string, { min: number; max: number }>> => {
    const rows = await prisma.productDye.findMany({
      where: { dye: { slug: { in: slugs } }, product: { status: 'ACTIVE', stock: { gt: 0 } } },
      select: { dye: { select: { slug: true } }, product: { select: { price: true } } },
    });
    const out: Record<string, { min: number; max: number }> = {};
    for (const r of rows) {
      const range = out[r.dye.slug];
      const price = r.product.price;
      out[r.dye.slug] = range ? { min: Math.min(range.min, price), max: Math.max(range.max, price) } : { min: price, max: price };
    }
    return out;
  },
  ['home-dye-price-ranges'],
  { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] },
);

/** The family's account of a pot, found by its dye slug (`colourDyeSlug`). */
function storyFor(dyeSlug: string) {
  const id = Object.keys(colourDyeSlug).find((k) => colourDyeSlug[k] === dyeSlug);
  return colourStories.find((s) => s.id === id);
}

/**
 * "Shop by colour", sized to one screen from `lg`.
 *
 * The colours are one explorer (`ColourExplorer`): the shop's dye pots under
 * the `Dye` table's names, and for the chosen one its story from
 * `colourStories` on a ground of its own colour (the same `ink` pairing
 * `audit:ink` checks), three pieces painted with it, and a link to all of them.
 * It moves through the palette on its own. (The price bands are under "Shop by
 * type", beside the other way of choosing what to look at.)
 *
 * Only what can be bought is offered: a dye with nothing on sale
 * today is left out rather than leading to an empty list.
 */
export async function ShopByColour() {
  const dyes = await getTypeDyes();
  const pots = dyes.filter((d) => d._count.products > 0);
  if (pots.length < 2) return null;

  const [pieces, ranges] = await Promise.all([
    readColourPieces(pots.map((d) => d.slug)),
    readDyePriceRanges(pots.map((d) => d.slug)),
  ]);
  const colours: ExplorerColour[] = pots.map((d) => {
    const story = storyFor(d.slug);
    return {
      slug: d.slug,
      name: d.name,
      hex: d.hex,
      ink: story?.ink ?? 'dark',
      localName: story?.localName,
      method: story?.method,
      source: d.source,
      note: story?.note,
      storyHref: story ? `/heritage/colours#colour-${story.id}` : '/heritage/colours',
      count: d._count.products,
      minPrice: ranges[d.slug]?.min ?? null,
      maxPrice: ranges[d.slug]?.max ?? null,
      pieces: pieces[d.slug] ?? [],
    };
  });

  return (
    <section
      id="colours"
      aria-labelledby="colours-heading"
      className="bg-cotton-100 pb-5 pt-6 dark:bg-card md:py-12 lg:py-9"
    >
      <div className="container">
        {/* A compact header: the section must fit one screen with its panel. */}
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between md:gap-10">
          <div className="min-w-0">
            <p className="eyebrow">{homeCraft.eyebrow}</p>
            <h2 id="colours-heading" className="mt-2 text-display-sm md:text-display-md">
              {homeCraft.dyesHeading}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground max-sm:hidden md:text-base">{homeCraft.dyesLead}</p>
          </div>
          <Link
            href="/heritage/colours"
            className="group/link inline-flex min-h-[2.75rem] shrink-0 items-center gap-1.5 self-start text-sm font-medium text-primary underline-offset-4 hover:underline max-sm:-mt-1 md:self-auto"
          >
            How each colour is made
            <ArrowRight
              className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        {colours.length > 1 && (
          <div className="mt-3 sm:mt-5">
            <ColourExplorer colours={colours} />
          </div>
        )}

      </div>
    </section>
  );
}
