import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { SectionHeader } from '@/components/layout/section-header';
import { CollectionCards, type CollectionCard } from '@/components/home/collection-cards';
import { ShopByType, ShopByTypeSkeleton } from '@/components/home/shop-by-type';
import { collectionDefs, homeCollectionCards } from '@/content/catalogue';
import { exploreGroups } from '@/content/explore';
import { getCollectionProducts } from '@/lib/queries';

/**
 * The index of the collection pages, and the place to look around: the three
 * collections, the five kinds of piece with the price ranges, and the rest of
 * the store in groups. The footer does not show here, so every way onward is in
 * the page.
 *
 * Titles and the rule each collection follows come from `collectionDefs`, the
 * same list the collection pages read; counts come from their own query.
 */

export const metadata: Metadata = {
  title: 'Collections',
  description:
    'Featured, premium and new work from the Srikalahasti workshop — each collection states how its pieces are chosen.',
  alternates: { canonical: '/collections' },
};

export const revalidate = 300;

async function collectionCards(): Promise<CollectionCard[]> {
  return Promise.all(
    homeCollectionCards.flatMap((card) => {
      const def = collectionDefs.find((c) => c.slug === card.slug);
      if (!def) return [];
      return [
        getCollectionProducts(def.kind, def.category, 0).then(({ total }) => ({
          title: def.title,
          blurb: card.blurb,
          criterion: def.criterion,
          href: `/collections/${def.slug}`,
          image: card.image,
          count: total,
        })),
      ];
    }),
  );
}

export default async function CollectionsPage() {
  return (
    <>
      <header className="border-b border-border bg-cotton-100 pb-12 pt-12 md:pb-16 md:pt-16 dark:bg-card">
        <div className="container">
          <Breadcrumbs trail={[{ label: 'Collections' }]} />
          <SectionHeader
            as="h1"
            size="lg"
            eyebrow="The store"
            title="Collections"
            lead="Each collection shows how its pieces are chosen. A piece can belong to more than one."
          />
        </div>
      </header>

      <section className="section-y-sm" aria-label="The collections">
        <div className="container">
          <CollectionCards cards={await collectionCards()} />
        </div>
      </section>

      <section className="section-y-sm" aria-labelledby="types-heading">
        <div className="container">
          <Suspense fallback={<ShopByTypeSkeleton />}>
            <ShopByType />
          </Suspense>
        </div>
      </section>

      <section className="section-y-sm border-t border-border bg-cotton-100 dark:bg-card" aria-labelledby="explore-heading">
        <div className="container">
          <SectionHeader id="explore-heading" eyebrow="Look around" title="Explore the store" />
          <div className="mt-7 grid gap-8 md:grid-cols-3 md:gap-6">
            {exploreGroups.map((group) => (
              <div key={group.title} className="min-w-0">
                <h3 className="eyebrow">{group.title}</h3>
                <ul className="mt-4 flex flex-col gap-3">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="group flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3 transition-colors duration-swift ease-swift hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        <span className="min-w-0">
                          <span className="block font-display text-lg leading-snug transition-colors group-hover:text-primary">
                            {link.label}
                          </span>
                          <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{link.hint}</span>
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-primary transition-transform motion-safe:group-hover:translate-x-0.5"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
