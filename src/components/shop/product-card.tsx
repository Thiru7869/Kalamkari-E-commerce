import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { WishlistButton } from './wishlist-button';
import { HoverImage } from './hover-image';
import { QuickAdd } from './quick-add';
import { QuickViewButton } from './quick-view-button';
import { KalamFrameLines } from '@/components/motion/kalam-border';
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
  handWork = false,
  plateClassName,
  priceTag = false,
  framed = false,
  fillPlate = false,
  clothOnly = false,
  detail = false,
  quickAdd,
}: {
  /**
   * The availability line names the cloth alone. For a grid whose header has
   * already said every piece is one of one, repeating it on each card is noise.
   */
  clothOnly?: boolean;
  /**
   * The shop's feature plate: the piece's one-line summary and, where the
   * store has confirmed it, who painted it. Both are columns the card already
   * reads, and both say what the product page says.
   */
  detail?: boolean;
  /** An "Add to bag" control on the card: `wide` under a feature plate, `small` beside a price. */
  quickAdd?: 'wide' | 'small' | 'icon';
  /**
   * The plate takes the card's spare height instead of the text (with a
   * `plateClassName` that lets it grow), so a card sized by its grid row
   * keeps its name and price together under the picture.
   */
  fillPlate?: boolean;
  /** Draw the painted-panel frame over the plate (the shop's feature plates). */
  framed?: boolean;
  /** Overrides the plate's 5:6 ratio, e.g. for the shop's wide feature plate. */
  plateClassName?: string;
  /** The shop's swing-tag price: the price on a small cloth tag. */
  priceTag?: boolean;
  /**
   * The home page's hover detail: on a pointer that can hover, or when the
   * card holds keyboard focus, the cloth line gives way to the recorded days
   * of hand-work and a kalam underline is drawn under the name. Touch screens
   * keep the plain card. The figure is the one the product page prints, so
   * the card never says anything the piece's own page does not.
   */
  handWork?: boolean;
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
  const availability = [
    product.fabric?.name,
    soldOut ? 'Sold' : clothOnly ? null : product.stock === 1 ? 'One of one' : 'Available',
  ]
    .filter(Boolean)
    .join(' · ');
  // Only a recorded figure, and never on a sold piece.
  const showDays = handWork && !soldOut && (product.craftDays ?? 0) > 0;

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
      {/* `cloth-reveal` is inert on its own; inside a `RevealMark` (the home
          page's shelf) it gives the photograph the outline-first reveal. */}
      <div className={cn('cloth-reveal relative aspect-[5/6] overflow-hidden rounded-sm bg-cotton-300', plateClassName)}>
        <Image
          src={image}
          alt={`${product.name} — hand-painted Kalamkari`}
          fill
          sizes={sizes}
          priority={priority}
          className={cn(
            'object-cover transition-transform duration-500 ease-out',
            'motion-safe:group-hover:scale-[1.035]',
            soldOut && 'opacity-70',
          )}
        />

        {framed && <KalamFrameLines />}

        {/* The second view, on hover and keyboard focus — see HoverImage. */}
        {secondImage && !soldOut && <HoverImage src={secondImage} sizes={sizes} />}

        {/* The hover cue: a madder line drawn along the foot of the plate,
            left to right, the way the kalam rule is drawn under a heading.
            It used to be a dark gradient with "View the piece" laid over the
            drawing; the line says the same without covering the work.
            Decorative — the card's own link names where it goes. */}
        {!soldOut && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[3px] origin-left scale-x-0 bg-primary transition-transform duration-500 ease-kalam group-focus-within:scale-x-100 motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-x-100"
          />
        )}

        {/* Inside the frame's corner diamonds when the plate is framed. */}
        <div className={cn('pointer-events-none absolute flex flex-col items-start gap-1.5', framed ? 'left-5 top-5' : 'left-2 top-2')}>
          {product.masterpiece && (
            <Badge variant="plate">
              <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-primary" />
              {/* "Signed" alone on a phone, where a half-width plate puts the
                  full phrase under the wishlist heart. */}
              Signed<span className="max-sm:hidden">&nbsp;piece</span>
            </Badge>
          )}
          {onSale && !soldOut && <Badge>Reduced</Badge>}
        </div>

        {/* Only inside a `QuickViewList`; elsewhere this renders nothing. */}
        <QuickViewButton productId={product.id} productName={product.name} inset={framed} />

        <div className={cn('absolute', framed ? 'right-5 top-5' : 'right-2 top-2')}>
          <WishlistButton
            productId={product.id}
            initialWishlisted={wishlisted}
            className="rounded-full bg-background/85 shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
          />
        </div>
      </div>

      {/* With `fillPlate` the plate takes the spare height; otherwise the text does. */}
      <div className={cn('flex flex-col pt-3', !fillPlate && 'flex-1')}>
        {/*
          The cloth and one line on availability, set small above the name —
          the label on a gallery wall, read before the title.

          The card used to carry a two-line summary, the days of hand-work, a
          "painted by" line and two badges over the photograph. All of that is
          still on the product page, where a buyer who has chosen is deciding;
          on a grid of forty-odd pieces it made every card a paragraph and the
          grid a wall. The availability line says in words what the "one of one"
          badge said on the picture, so the drawing itself is left uncovered.
        */}
        <p
          className={cn(
            'text-xs leading-relaxed',
            soldOut ? 'text-muted-foreground' : 'text-foreground/80',
          )}
        >
          {showDays ? (
            // Both lines share one grid cell, so the swap never changes the
            // card's height. The days line is `aria-hidden`: it is the product
            // page's figure, shown there in full, and a line that exists only
            // on hover should not be read as part of the card.
            <span className="grid">
              <span className="[grid-area:1/1] motion-safe:transition-opacity motion-safe:duration-200 group-focus-within:opacity-0 [@media(hover:hover)]:group-hover:opacity-0">
                {availability}
              </span>
              <span
                aria-hidden="true"
                className="text-primary opacity-0 [grid-area:1/1] motion-safe:transition-opacity motion-safe:duration-200 group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
              >
                {product.craftDays} days of hand-work
              </span>
            </span>
          ) : (
            availability
          )}
        </p>

        <h3 className="mt-1 font-display text-base leading-snug [text-wrap:balance] sm:text-lg">
          <Link
            href={`/product/${product.slug}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showDays ? (
              // An inline background, not `.link-underline`: the link's
              // `::after` is already the stretched hit area, and a background
              // underline follows a name that wraps onto two lines.
              <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-px motion-safe:transition-[background-size] motion-safe:duration-300 motion-safe:ease-out group-focus-within:bg-[length:100%_1px] [@media(hover:hover)]:group-hover:bg-[length:100%_1px]">
                {product.name}
              </span>
            ) : (
              product.name
            )}
          </Link>
        </h3>

        {detail && product.summary && (
          <p className="mt-1.5 line-clamp-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
            {product.summary}
          </p>
        )}
        {detail && (product.artisan || (product.craftDays ?? 0) > 0) && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            {[
              product.artisan && `Painted by ${product.artisan}`,
              (product.craftDays ?? 0) > 0 && `${product.craftDays} days of hand-work`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}

        {/*
          Wraps. On a 320px phone a small card is ~135px wide, and a piece on
          sale carries two prices before its 44px bag button: on one line the
          button was pushed past the card and widened the whole page by 49px.
        */}
        <div className={cn('mt-auto flex min-w-0 flex-wrap gap-x-2 gap-y-1 pt-2', quickAdd ? 'items-center' : 'items-baseline')}>
          <span
            className={cn(
              'tabular text-[0.9375rem] font-medium',
              priceTag && 'swing-tag',
            )}
          >
            {formatPrice(product.price)}
          </span>
          {onSale && (
            <span className="tabular text-sm text-muted-foreground line-through">
              {formatPrice(product.compareAtPrice!)}
            </span>
          )}
          {rating != null && (
            <span className="ml-auto text-xs text-muted-foreground">
              <span aria-hidden="true">★ </span>
              {rating.toFixed(1)}
              <span className="sr-only"> out of 5, from {product.ratingCount} reviews</span>
            </span>
          )}
          {quickAdd && !soldOut && (
            <QuickAdd
              productId={product.id}
              productName={product.name}
              wide={quickAdd === 'wide'}
              iconOnly={quickAdd === 'icon'}
              className={rating != null ? undefined : 'ml-auto'}
            />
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
/**
 * A row of pieces on the home page: a swipeable rail on a phone (one row, the
 * next card peeking in so it is clearly scrollable), four across from `md`.
 *
 * Eight cards in a two-column grid made each home section two screens tall on
 * a phone and two and a half on a tablet; the rail keeps every piece and
 * costs one row. The negative margin lets the rail run to the screen edge
 * while its first card still lines up with the container.
 */
export const HOME_RAIL =
  'snap-rail -mx-5 gap-3 px-5 pb-2 sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-4 md:gap-x-5 md:gap-y-7 md:overflow-visible md:px-0 md:pb-0';

/** One card in `HOME_RAIL`: just over two to a phone screen, a grid cell from `md`. */
export const HOME_RAIL_ITEM = 'flex w-[44%] md:w-auto';

export const PRODUCT_GRID_GAP = 'gap-x-2.5 gap-y-5 sm:gap-x-3.5 sm:gap-y-7 md:gap-x-5';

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
