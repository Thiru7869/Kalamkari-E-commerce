import { ProductCard } from './product-card';
import { readRecentlyViewed } from '@/lib/recently-viewed';
import { getRecentlyViewed } from '@/lib/queries';
import { getWishlistIds } from '@/lib/cart';
import { KalamRule } from '@/components/motion/kalam-rule';
import { cn } from '@/lib/utils';

/** From `lg`, as many columns as there are pieces (four to six), so the row is never half empty. */
const LG_COLS: Record<number, string> = {
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-5',
  6: 'lg:grid-cols-6',
};

/**
 * The pieces this visitor has already opened.
 *
 * Non-intrusive by construction: it renders **nothing at all** until there are
 * at least two pieces to show. One card is not a history, it is the page you
 * just came from, and a section heading over a single thumbnail is furniture.
 *
 * It earns its place on a catalogue like this one specifically because almost
 * every piece is one of one. On a shop with stock, going back to something you
 * liked is a search away. Here the thing you liked may be gone by the time you
 * come back for it, and there is no second one — so the cheapest possible path
 * back to it is worth a strip at the foot of the page.
 *
 * A rail on a phone and a grid from `sm`, using the same snap behaviour the
 * rest of the site's horizontal strips use.
 */
export async function RecentlyViewed({
  excludeId,
  className,
}: {
  /** The piece currently being read — never shown in its own history. */
  excludeId?: string;
  className?: string;
}) {
  const ids = await readRecentlyViewed();
  const products = await getRecentlyViewed(ids, excludeId);

  if (products.length < 2) return null;

  const wishlistIds = await getWishlistIds();

  return (
    <section
      aria-labelledby="recently-viewed-heading"
      className={cn('border-t border-border section-y', className)}
    >
      <div className="container">
        {/* The same heading block as every other section of the home page:
            eyebrow, title, the kalam rule, and the line that matters most. */}
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <p className="eyebrow">Recently viewed</p>
            <h2 id="recently-viewed-heading" className="mt-3 text-display-md">
              Pieces you have opened
            </h2>
            <KalamRule className="mt-4" />
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            Kept on this device for a month. Nothing here is reserved.
          </p>
        </div>

        {/*
          The second line above is not a disclaimer, it is the fact that
          matters most on this particular catalogue: looking at a one-of-one
          piece holds nothing, and somebody returning to a rail like this a
          week later needs to know that before they assume otherwise.
        */}

        <ul
          className={cn(
            'snap-rail mt-8 -mx-5 gap-3 px-5 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-x-5 sm:gap-y-7 sm:overflow-visible sm:px-0',
            LG_COLS[Math.min(6, Math.max(4, products.length))],
          )}
        >
          {products.map((product) => (
            <li key={product.id} className="flex w-[44%] sm:w-auto">
              <ProductCard
                product={product}
                wishlisted={wishlistIds.has(product.id)}
                className="w-full"
                sizes="(min-width: 1024px) 20vw, (min-width: 640px) 24vw, 44vw"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
