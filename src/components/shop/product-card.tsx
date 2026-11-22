import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { WishlistButton } from './wishlist-button';
import { HoverImage } from './hover-image';
import { formatPrice, averageRating } from '@/lib/utils';
import { primaryImage, toList } from '@/lib/serialize';
import type { ProductCardData } from '@/lib/queries';
import { cn } from '@/lib/utils';

export function ProductCard({
  product,
  wishlisted = false,
  priority = false,
  className,
  sizes = '(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw',
}: {
  product: ProductCardData;
  wishlisted?: boolean;
  /** Set on the first row above the fold so LCP is a real product image. */
  priority?: boolean;
  className?: string;
  sizes?: string;
}) {
  const image = primaryImage(product.images);
  /*
    The second photograph of the piece, where there is one. It is already in
    `images` — most pieces carry a detail or a reverse as their second frame —
    so showing it costs no query and no new asset.
  */
  const secondImage = toList(product.images)[1];
  const rating = averageRating(product.ratingSum, product.ratingCount);
  const soldOut = product.stock < 1;
  const onSale = product.compareAtPrice != null && product.compareAtPrice > product.price;

  return (
    <article className={cn('group relative flex flex-col', className)}>
      {/*
        5:6, not 3:4.

        At a fixed column width the card's height is set entirely by this
        ratio: 3:4 makes the plate 1.333 times its own width, 5:6 makes it
        1.2 — exactly 10% shorter, with nothing else on the card touched. It is
        expressed as a ratio rather than a height so it holds at every column
        width, from the two-up phone grid to the four-up desktop one.

        It stops at 5:6 rather than going squarer. A saree photographed for
        this catalogue is a tall object — pallu at the top, body falling away —
        and past about 5:6 the crop starts cutting the drop rather than framing
        it, which costs the one thing the card is for.
      */}
      <div className="relative aspect-[5/6] overflow-hidden rounded-sm bg-cotton-300">
        <Image
          src={image}
          alt={`${product.name} — hand-painted Kalamkari`}
          fill
          sizes={sizes}
          priority={priority}
          className={cn(
            'object-cover transition-transform duration-700 ease-out',
            'motion-safe:group-hover:scale-[1.035]',
            soldOut && 'opacity-70',
          )}
        />

        {/* The second view, on hover and keyboard focus — see HoverImage. */}
        {secondImage && !soldOut && <HoverImage src={secondImage} sizes={sizes} />}

        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1.5">
          {product.masterpiece && <Badge variant="gold">Signed piece</Badge>}
          {onSale && !soldOut && <Badge>Reduced</Badge>}
        </div>

        <div className="absolute right-2 top-2">
          <WishlistButton productId={product.id} initialWishlisted={wishlisted} />
        </div>
      </div>

      <div className="flex flex-1 flex-col pt-2.5">
        <h3 className="font-display text-lg leading-snug">
          <Link
            href={`/product/${product.slug}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {product.name}
          </Link>
        </h3>

        {/*
          The cloth, and one line on availability — nothing else but the price.

          The card used to carry a two-line summary, the days of hand-work, a
          "painted by" line and two badges over the photograph. All of that is
          still on the product page, where a buyer who has chosen is deciding;
          on a grid of forty-odd pieces it made every card a paragraph and the
          grid a wall. The availability line says in words what the "one of one"
          badge said on the picture, so the drawing itself is left uncovered.
        */}
        {product.fabric && (
          <p className="mt-1 text-xs text-muted-foreground">{product.fabric.name}</p>
        )}
        <p
          className={cn(
            'mt-1 text-xs',
            soldOut ? 'text-muted-foreground' : 'text-foreground/80',
          )}
        >
          {soldOut ? 'Sold' : product.stock === 1 ? 'One of one · available' : 'Available'}
        </p>

        <div className="mt-auto flex items-baseline gap-2 pt-2.5">
          <span className="tabular font-medium">{formatPrice(product.price)}</span>
          {onSale && (
            <span className="tabular text-sm text-muted-foreground line-through">
              {formatPrice(product.compareAtPrice!)}
            </span>
          )}
          {rating != null && (
            <span className="ml-auto text-xs text-muted-foreground">
              <span aria-hidden="true">★ </span>
              {rating.toFixed(1)}
              <span className="sr-only">
                {' '}
                out of 5, from {product.ratingCount} reviews
              </span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * The gaps every grid of pieces uses.
 *
 * Stated once and imported, because there are several of these grids — the shop
 * listing, the type and collection pages and the related pieces on a product
 * page — and they were carrying hand-copied gap strings that had already begun
 * to disagree.
 *
 * A row gap is read against the height of the thing it separates, so the row
 * gap stays modest under a 5:6 plate: a larger one would add air between rows
 * while the page is supposed to be getting calmer.
 */
export const PRODUCT_GRID_GAP =
  'gap-x-2.5 gap-y-5 sm:gap-x-3.5 sm:gap-y-7 md:gap-x-5';

/**
 * The listing grid.
 *
 * Two across on a phone, three from `md`, four from `xl`. Two-up lets the card
 * carry everything it has — name, cloth, days, price, the wishlist heart at a
 * proper touch size — where the three-up grid it replaced had to strip all of
 * that away on a phone to fit a column of about 105px.
 *
 * `withSidebar` is for the shop listing, which gives the filters a 16rem column
 * from `lg`. Four columns in what is left would make each plate roughly 205px
 * at `xl`, smaller than the three-up they replace, so that grid stays at three
 * until `2xl`, where the container stops growing and four fit comfortably.
 */
export function ProductGrid({
  products,
  wishlistIds,
  priorityCount = 6,
  groupEvery,
  withSidebar = false,
}: {
  products: ProductCardData[];
  wishlistIds?: Set<string>;
  priorityCount?: number;
  /**
   * Break the run every N cards with a quiet marker.
   *
   * Thirty cards in one column is a wall — there is no way to say "about two
   * thirds down" to yourself, and no way to find your place again after opening
   * a piece and coming back. A rule and a number every ten gives the run a
   * scale without turning it back into pages.
   *
   * Omitted, the grid is one unbroken block, which is what a short rail wants.
   */
  groupEvery?: number;
  /** The grid sits beside the filter column, so it has less width to spend. */
  withSidebar?: boolean;
}) {
  if (!groupEvery || products.length <= groupEvery) {
    return (
      <Grid
        products={products}
        wishlistIds={wishlistIds}
        priorityCount={priorityCount}
        withSidebar={withSidebar}
      />
    );
  }

  const groups: ProductCardData[][] = [];
  for (let i = 0; i < products.length; i += groupEvery) {
    groups.push(products.slice(i, i + groupEvery));
  }

  return (
    <div>
      {groups.map((group, gi) => {
        const offset = gi * groupEvery;
        return (
          <div key={offset}>
            <Grid
              products={group}
              wishlistIds={wishlistIds}
              // Priority is counted across the whole run, not per group:
              // `i < priorityCount` inside each group would mark the first six
              // of every ten as LCP candidates and eagerly load eighteen images.
              priorityCount={Math.max(0, priorityCount - offset)}
              withSidebar={withSidebar}
            />

            {/*
              The marker.

              Not a link and not a control — every one of these cards is on
              this page already, and a number that looks like a pager but does
              nothing is worse than no number. It is a reference mark, so it is
              `aria-hidden` and the count beside it carries the same
              information in words for anybody who cannot see the rule.
            */}
            <div className="flex items-center gap-4 py-7 md:py-9" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              <span className="tabular font-inscription text-label uppercase tracking-[0.2em] text-muted-foreground/70">
                {gi + 1}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** One unbroken block of cards. The grid itself, without the grouping. */
function Grid({
  products,
  wishlistIds,
  priorityCount,
  withSidebar,
}: {
  products: ProductCardData[];
  wishlistIds?: Set<string>;
  priorityCount: number;
  withSidebar: boolean;
}) {
  return (
    <ul
      className={cn(
        'grid grid-cols-2 md:grid-cols-3',
        withSidebar ? '2xl:grid-cols-4' : 'xl:grid-cols-4',
        PRODUCT_GRID_GAP,
      )}
    >
      {products.map((product, i) => (
        <li key={product.id} className="flex">
          <ProductCard
            product={product}
            wishlisted={wishlistIds?.has(product.id)}
            priority={i < priorityCount}
            className="w-full"
          />
        </li>
      ))}
    </ul>
  );
}
