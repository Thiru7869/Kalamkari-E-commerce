import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

/**
 * Three ways into the catalogue, each a real collection with its live count.
 *
 * The cards used to tilt in 3D under the pointer with a travelling sheen and a
 * numbered badge. The numbers implied an order the three do not have, and the
 * tilt was the loudest motion on a page that is otherwise calm — it is now a
 * small lift, a slower zoom on the photograph and the arrow moving on, all
 * transform/opacity only and all off under reduced motion. That also leaves
 * the component with no client code at all.
 *
 * The photograph opens out to the card's edges on hover (`collection-plate`
 * in globals.css) — clip-path only.
 *
 * Below `sm` each card is a row (photograph beside text) rather than a 100px
 * column, so the title and count stay readable on a phone without three
 * full-height cards stacked down the page.
 */

export type CollectionCard = {
  title: string;
  blurb: string;
  href: string;
  image: string;
  /** Pieces in the collection that can be bought now, or null if unknown. */
  count: number | null;
  /** How the collection chooses its pieces. */
  criterion: string;
};

function countLine(count: number | null) {
  if (count == null) return null;
  if (count === 0) return 'None available right now';
  return count === 1 ? '1 piece available' : `${count} pieces available`;
}

export function CollectionCards({ cards }: { cards: CollectionCard[] }) {
  return (
    // `grid-cols-1`, not an implicit column: an implicit track is
    // `minmax(auto, 1fr)`, which grew to the row card's min-content and pushed
    // a 320px phone 33px sideways. `grid-cols-1` is `minmax(0, 1fr)`.
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-6">
      {cards.map((card) => {
        const count = countLine(card.count);
        return (
          <li key={card.href} className="flex min-w-0">
            <Link
              href={card.href}
              className="group flex w-full min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <article
                className={[
                  'relative flex w-full overflow-hidden rounded-sm border border-border bg-card',
                  'flex-row sm:flex-col',
                  'transition-[transform,box-shadow,border-color] duration-300 ease-out',
                  'group-hover:border-foreground/25 group-hover:shadow-[0_18px_40px_-30px_rgb(0_0_0/0.45)]',
                  'motion-safe:group-hover:-translate-y-0.5',
                ].join(' ')}
              >
                {/* The photograph sits a little inside the card and opens out
                    to its edges under the pointer (`collection-plate`), then
                    zooms slowly. At rest and under reduced motion it is full. */}
                <div className="collection-plate relative aspect-[4/3] w-2/5 shrink-0 overflow-hidden bg-cotton-300 sm:w-full">
                  <Image
                    src={card.image}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 32vw, 40vw"
                    className="object-cover transition-transform [transition-duration:1200ms] ease-out motion-safe:group-hover:scale-[1.06]"
                  />
                </div>

                <div className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
                  <h2 className="font-display text-lg leading-snug md:text-xl">{card.title}</h2>
                  {count && (
                    <p className="tabular mt-1 text-sm font-medium text-foreground/80">{count}</p>
                  )}
                  <p className="mt-2 hidden text-sm leading-relaxed text-muted-foreground sm:block">
                    {card.blurb}
                  </p>
                  <p className="mt-3 flex-1 text-xs leading-relaxed text-muted-foreground">{card.criterion}</p>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-medium text-primary">
                    See the collection
                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform duration-300 motion-safe:group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </article>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
