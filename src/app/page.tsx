import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HeroCarousel } from '@/components/home/hero-carousel';
import { ShelfNow, ShelfNowSkeleton, getHeroPieces } from '@/components/home/shelf-now';
import { ShopByColour } from '@/components/home/shop-by-colour';
import { FamilyProfiles, type FamilyPiece, type FamilyProfile } from '@/components/home/family-profiles';
import { unstable_cache } from 'next/cache';
import { CATALOGUE_TAG, HOME_CACHE_SECONDS } from '@/lib/catalogue-cache';
import { getArtisanProducts } from '@/lib/queries';
import { ShopByType, ShopByTypeSkeleton } from '@/components/home/shop-by-type';
import { CraftBand } from '@/components/home/craft-band';
import { HeritageThread } from '@/components/home/heritage-thread';
import { BeforeYouBuy } from '@/components/home/before-you-buy';
import { SectionDots } from '@/components/home/section-dots';
import { KalamBorder } from '@/components/motion/kalam-border';
import { RecentlyViewed } from '@/components/shop/recently-viewed';
import { SectionHeader } from '@/components/layout/section-header';
import { RevealOnScroll } from '@/components/motion/reveal-on-scroll';
import {
  family,
  familyGeneration,
  familyGivenName,
  familyHref,
  familyPhoto,
  familyWorkshopNote,
} from '@/content/family';
import { homeCategorySlides, homeHeritage, homeHero, homeSections, type HeroSlide } from '@/content/home';
import { storyHref, storyPages, storyTrust } from '@/content/story-pages';
import { site } from '@/content/site';
import { primaryImage } from '@/lib/serialize';
import { absoluteUrl, formatPrice } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Hand-painted Kalamkari sarees, dupattas and paintings — Srikalahasti',
  description: site.description,
  alternates: { canonical: '/' },
};

/**
 * The hero's frames: the store's best work that can be bought today.
 *
 * `getHeroPieces` (shelf-now.tsx) reads the signed pieces, falling back to the
 * featured ones, in stock only, so the hero never shows a sold piece. With
 * fewer than two of either it shows the five category photographs instead —
 * a carousel of one is not a carousel. The sections below read the same
 * cached answer so that none of them repeats a piece shown here.
 */
async function heroSlides(): Promise<{ slides: HeroSlide[]; label: string }> {
  const hero = await getHeroPieces();
  const items = hero.items;
  if (hero.kind === 'none') return { slides: homeCategorySlides, label: 'Kalamkari by kind' };

  return {
    label: hero.kind === 'featured' ? homeHero.featuredLabel : homeHero.carouselLabel,
    slides: items.map((p) => ({
      id: p.id,
      title: p.name,
      // The same availability words the product card uses.
      detail: [p.fabric?.name, formatPrice(p.price), p.stock === 1 ? 'One of one' : 'Available']
        .filter(Boolean)
        .join(' · '),
      href: `/product/${p.slug}`,
      image: primaryImage(p.images),
      alt: `${p.name} — hand-painted Kalamkari`,
    })),
  };
}

/**
 * The five family profiles, read from `family.ts` and nothing else.
 *
 * Only the fields the profile shows are passed to the client — the first
 * paragraph of `body` and the one `more` note about the person's own work
 * (`workshopNote`). The rest stays on the server and on /our-story.
 *
 * The generation is derived, not written: `family.ts` records the two founders
 * that the other three are their children.
 */
/**
 * Up to three pieces on sale credited to each family member (`Product.artisan`,
 * matched on the full name as /our-story/<id> does). Shared across requests and
 * cleared with the catalogue; plain strings and numbers only.
 */
const readFamilyPieces = unstable_cache(
  async (): Promise<Record<string, { pieces: FamilyPiece[]; total: number }>> => {
    const rows = await Promise.all(family.map((m) => getArtisanProducts(m.name, 3)));
    return Object.fromEntries(
      family.map((m, i) => [
        m.id,
        {
          total: rows[i].total,
          pieces: rows[i].items.map((p) => ({
            slug: p.slug,
            name: p.name,
            price: p.price,
            image: primaryImage(p.images),
          })),
        },
      ]),
    );
  },
  ['home-family-pieces'],
  { revalidate: HOME_CACHE_SECONDS, tags: [CATALOGUE_TAG] },
);

async function familyProfiles(): Promise<FamilyProfile[]> {
  const pieces = await readFamilyPieces();
  return family.map((m) => {
    const parts = m.name.split(' ');
    return {
      id: m.id,
      name: m.name,
      late: m.late ?? false,
      initial: parts.length > 1 ? parts[0] : '',
      // Given name only under a thumbnail; the full name is everywhere else.
      givenName: familyGivenName(m),
      generation: familyGeneration(m),
      role: m.role,
      summary: m.short,
      workshop: familyWorkshopNote(m),
      biography: m.body[0],
      quote: m.quote,
      photo: familyPhoto(m),
      accent: { bg: m.accent.bg, text: m.accent.text, wash: m.accent.wash },
      href: familyHref(m),
      pieces: pieces[m.id]?.pieces ?? [],
      pieceTotal: pieces[m.id]?.total ?? 0,
    };
  });
}

/**
 * The stops on the heritage line, each opening its own hidden page under
 * /story (`storyPages`).
 */
const threadPages = storyPages.map((p) => ({
  href: storyHref(p.slug),
  title: p.title,
  intro: p.intro,
  dye: p.dye.hex,
}));

/**
 * The home page, weighted the way the store asked: about seven parts shopping,
 * two parts family, one part craft.
 *
 * Order: hero (the best work on sale, and the terms of buying) → for a
 * returning visitor, the pieces they opened → shop by type → on the shelf now
 * → shop by colour → the craft in one band → the heritage line → the family → before you order,
 * which ends back in the shop. Shopping stays together at the top and the last
 * doubts are answered last. Only the hero moves on its own. A painted border
 * (`KalamBorder`) closes the hero. Every piece, price and count is read from the
 * catalogue through the shop's own queries; every line of copy from
 * `src/content`.
 *
 * There is no first-visit dialog: the page opens on product.
 */
export default async function HomePage() {
  const hero = await heroSlides();

  return (
    <>
      {/* 1 · Hero */}
      <section className="bg-cotton-100 dark:bg-card" aria-labelledby="home-heading">
        {/* Three grid items. Below `lg` they stack as text, photograph, proof, so
            a phone opens on what this is and the way into the shop. From `lg`
            the photograph takes the larger column and spans every row, and
            text and proof sit together beside it, centred by the two `1fr`
            rows around them. */}
        <div className="container grid gap-9 py-8 md:py-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-14 lg:gap-y-0 lg:py-8 xl:gap-x-20 2xl:py-10">
          <div className="min-w-0 lg:col-start-1 lg:row-start-2 lg:max-w-xl">
            <p className="eyebrow hero-in">{homeHero.eyebrow}</p>
            {/* Never hidden — it can be the LCP on a phone — so it only settles
                a fraction of an em. */}
            <h1 id="home-heading" className="hero-rise mt-4 text-display-lg lg:[@media(max-height:800px)]:text-display-md">
              {homeHero.heading}
            </h1>
            <p className="mt-5 text-body-lg text-muted-foreground">{homeHero.lead}</p>

            <div
              className="hero-in mt-8 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:flex-wrap sm:items-center"
              style={{ '--i': 2 } as React.CSSProperties}
            >
              <Button asChild size="lg" className="btn-soak hover:bg-primary active:bg-primary sm:px-8">
                <Link href="/shop">
                  Shop the collection
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              {/* The second way in is a link, not a second button: one clear
                  action, and beside it the proof of the claim the page makes. */}
              <Link
                href={homeHero.learnMore.href}
                className="group/link inline-flex min-h-[2.75rem] items-center justify-center gap-1.5 whitespace-nowrap text-base font-medium text-foreground underline decoration-primary/40 decoration-1 underline-offset-[6px] transition-colors hover:decoration-primary sm:justify-start"
              >
                {homeHero.learnMore.label}
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 text-primary transition-transform motion-safe:group-hover/link:translate-x-0.5"
                />
              </Link>
            </div>

          </div>

          <div className="min-w-0 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:self-center">
            <HeroCarousel slides={hero.slides} label={hero.label} />
          </div>

          <div className="min-w-0 lg:col-start-1 lg:row-start-3 lg:max-w-xl">
            {/* Four terms of buying, each stated plainly and each a link to
                the page that sets it out. */}
            <ul
              aria-label="Why buy here"
              className="hero-in grid grid-cols-1 gap-x-6 gap-y-1 border-t border-border/80 pt-4 sm:grid-cols-2 lg:mt-7 lg:[@media(max-height:800px)]:mt-5 lg:[@media(max-height:800px)]:pt-3"
              style={{ '--i': 3 } as React.CSSProperties}
            >
              {homeHero.proof.map((item) => (
                <li key={item.href} className="min-w-0">
                  <Link
                    href={item.href}
                    className="group/proof inline-flex min-h-[2.25rem] items-center gap-2 rounded-sm text-sm leading-snug text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-[2.75rem]"
                  >
                    <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                    <span>
                      {item.text}
                      {'price' in item && item.price ? ` ${formatPrice(item.price)}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <p
              className="hero-in mt-6 max-w-lg text-sm leading-relaxed text-muted-foreground lg:[@media(max-height:760px)]:hidden"
              style={{ '--i': 4 } as React.CSSProperties}
            >
              {homeHero.signature.text}{' '}
              <Link
                href={homeHero.signature.link.href}
                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                {homeHero.signature.link.label}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </p>
          </div>
        </div>
      </section>

      <KalamBorder />

      {/* For a returning visitor only: the pieces they opened last time, right
          under the hero, so picking up where they left off costs no scrolling.
          Renders nothing until there are two pieces to show. */}
      <Suspense fallback={null}>
        <RecentlyViewed />
      </Suspense>

      {/* 2 · Shop by type and price — the five kinds of piece and the price bands, with live counts */}
      <section className="section-y-sm" aria-labelledby="types-heading">
        <div className="container">
          <Suspense fallback={<ShopByTypeSkeleton />}>
            <ShopByType />
          </Suspense>
        </div>
      </section>

      {/* 3 · On the shelf now */}
      <section className="section-y-sm" aria-labelledby="shelf-heading">
        <div className="container">
          <Suspense fallback={<ShelfNowSkeleton />}>
            <ShelfNow />
          </Suspense>
        </div>
      </section>

      {/* 4 · Shop by colour — the shop's own pots, under
          the shop's own names; each leads to the pieces on sale. */}
      <Suspense fallback={null}>
        <ShopByColour />
      </Suspense>

      {/* 5 · The craft, in one band: how the colours and pieces above are made. */}
      <CraftBand />

      {/* The way into the rest of the story: one line, seven pages. */}
      <HeritageThread pages={threadPages} copy={homeHeritage} trust={storyTrust} />

      {/* 6 · Family: the people who do that work, with their own pieces */}
      <section className="section-y-sm bg-cotton-100 dark:bg-card" aria-labelledby="family-heading">
        <div className="container">
          <SectionHeader
            reveal
            eyebrow={site.location.town}
            title="Our family"
            id="family-heading"
            action={{ label: 'The family’s story', href: '/our-story' }}
          />
          <RevealOnScroll delay={0.08} className="mt-5 min-w-0">
            <FamilyProfiles members={await familyProfiles()} />
          </RevealOnScroll>
        </div>
      </section>

      {/* 7 · Before you order: the last doubts, answered from faq.ts. The page
          ends here, with one more way into the shop. */}
      <BeforeYouBuy />

      <SectionDots sections={homeSections} />

      {/* Structured data: the store as a local business. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Store',
            name: site.name,
            description: site.description,
            url: absoluteUrl(),
            image: absoluteUrl('/images/og/default.jpg'),
            address: {
              '@type': 'PostalAddress',
              streetAddress: site.location.street,
              addressLocality: site.location.town,
              addressRegion: site.location.state,
              postalCode: site.location.postalCode,
              addressCountry: 'IN',
            },
            hasMap: site.location.mapsUrl,
            // No openingHoursSpecification: the closing time is not published,
            // and schema.org has no way to state an opening time alone without
            // asserting a closing one we would be inventing.
            makesOffer: {
              '@type': 'Offer',
              itemOffered: {
                '@type': 'Product',
                name: 'Hand-painted Srikalahasti Kalamkari',
                material: 'Natural dyes on cotton and silk',
              },
            },
          }),
        }}
      />
    </>
  );
}
