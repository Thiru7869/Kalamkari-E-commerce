import { ProductCard } from '@/components/shop/product-card';
import { KalamBorder } from '@/components/motion/kalam-border';
import type { ProductCardData } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Pieces in one register: one feature plate and four beside it. */
const REGISTER_SIZE = 5;

/** A wide register: one feature and six, five columns across. */
const WIDE_REGISTER_SIZE = 7;

/** Registers on one page of the shop: the feature sits left, right, left, right. */
const REGISTERS_PER_PAGE = 4;

/** The shop's page size. Other listings (search, the home shelves) keep `PAGE_SIZE`. */
export const SHOP_PAGE_SIZE = REGISTER_SIZE * REGISTERS_PER_PAGE;

/**
 * The shop grid as a Kalamkari panel is read: in registers, bands of scenes
 * one above the other, each closed by a painted border.
 *
 * Every full register is five pieces — one feature plate two columns wide and
 * two rows tall, and four beside it — and the feature swaps sides from one
 * register to the next, the way the bands of a panel alternate. A page of
 * twenty is four registers. A register with fewer than five (the last page) is a
 * plain row, because a feature plate with nothing beside it is just a big card.
 *
 * Below `lg` the grid is two across and the feature plate runs the full width:
 * portrait on a phone (a saree is a tall thing), landscape on a tablet.
 *
 * Each piece carries its catalogue number for the listing ("No. 07"), counted
 * from the first piece on the first page, so numbers are stable across pages.
 */
export function ShopRegisters({
  items,
  wishlistIds,
  firstNumber,
  numbered = true,
  eager = true,
  fitViewport = true,
  categoryLabel = 'always',
  compactAdd = false,
  wide = false,
}: {
  /**
   * One feature and six beside it, five columns from `lg`: for a band that
   * runs the full container width (the home shelf). One register only.
   */
  wide?: boolean;
  /**
   * Size a full register to the window (the shop, where it sits full width).
   * Off, the four small plates keep their own 5:6 and the feature takes the
   * height they make — the home shelf, where a narrower column squeezed them
   * into strips under the window rule.
   */
  fitViewport?: boolean;
  /**
   * `mixed`: name the category only in a register that holds more than one,
   * so five sarees are not each labelled "Sarees".
   */
  categoryLabel?: 'always' | 'mixed';
  /** The small cards' add-to-bag as an icon; the feature keeps the full button. */
  compactAdd?: boolean;
  /** Print "No. 07" over each piece. The home shelf is not a numbered listing. */
  numbered?: boolean;
  /** Load the first register's photographs eagerly. Off below the fold. */
  eager?: boolean;
  items: ProductCardData[];
  wishlistIds: Set<string>;
  /** The listing number of `items[0]`: `(page - 1) * SHOP_PAGE_SIZE + 1`. */
  firstNumber?: number;
}) {
  const start = firstNumber ?? 1;
  const size = wide ? WIDE_REGISTER_SIZE : REGISTER_SIZE;
  const registers: ProductCardData[][] = [];
  for (let i = 0; i < items.length; i += size) {
    registers.push(items.slice(i, i + size));
  }

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      {registers.map((register, r) => {
        const full = register.length === size;
        // The window rule applies only where it was asked for.
        const fitted = full && fitViewport;
        const showCategory =
          categoryLabel === 'always' || new Set(register.map((p) => p.category?.slug)).size > 1;
        const labelled = numbered || showCategory;
        const featureRight = r % 2 === 1;
        return (
          <div key={register[0].id} className="flex flex-col gap-8 md:gap-10">
            {r > 0 && <KalamBorder className="opacity-80" />}
            <ol
              className={cn(
                'grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-7 lg:gap-x-6',
                wide ? 'sm:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4',
                /*
                  One register, one screen. From `lg` a full register is two
                  equal rows sized to the window under the sticky shop bar
                  (up to about 12rem when the site header is showing and a filter is applied), so the feature
                  plate and the four beside it are seen together. Clamped: a
                  short window still gets a usable plate, a tall one does not
                  stretch the pieces into strips.
                */
                full && 'lg:grid-flow-dense lg:grid-rows-2 lg:gap-y-6',
                fitted && 'lg:h-[clamp(32rem,calc(100svh-12.5rem),54rem)]',
              )}
              aria-label={`Pieces ${start + r * size} to ${start + r * size + register.length - 1}`}
            >
              {register.map((product, i) => {
                const n = start + r * size + i;
                const feature = full && i === 0;
                const label = labelled && (
                  <p className="mb-1.5 flex min-w-0 items-baseline gap-1.5 font-inscription text-xs uppercase tracking-[0.1em] text-muted-foreground sm:gap-2 sm:tracking-[0.16em]">
                    {numbered && (
                      <span className="shrink-0 whitespace-nowrap text-primary">No.&nbsp;{String(n).padStart(2, '0')}</span>
                    )}
                    {/* On a phone a small card is half the width: the number alone. */}
                    {numbered && showCategory && product.category && (
                      <span aria-hidden="true" className={feature ? undefined : 'max-sm:hidden'}>
                        ·
                      </span>
                    )}
                    {showCategory && product.category && <span className={cn('min-w-0 truncate', numbered && !feature && 'max-sm:hidden')}>{product.category.name}</span>}
                  </p>
                );
                return (
                  <li
                    key={product.id}
                    className={cn(
                      'flex min-w-0 flex-col',
                      (fitted || feature) && 'lg:min-h-0',
                      feature && (wide ? 'col-span-2 sm:col-span-3 lg:col-span-2 lg:row-span-2' : 'col-span-2 lg:row-span-2'),
                      feature && featureRight && 'lg:col-start-3',
                    )}
                  >
                    {label}
                    <ProductCard
                      product={product}
                      wishlisted={wishlistIds.has(product.id)}
                      priority={eager && r === 0 && (feature || i < 3)}
                      priceTag
                      handWork
                      framed={feature}
                      fillPlate={fitted || (full && feature)}
                      clothOnly
                      detail={feature}
                      quickAdd={feature ? 'wide' : compactAdd ? 'icon' : 'small'}
                      className={cn('flex-1', (fitted || feature) && 'lg:min-h-0')}
                      plateClassName={
                        feature
                          ? // Portrait on a phone, where a saree is a tall thing and a
                            // landscape crop cut its drop; landscape on a tablet.
                            // Edge to edge on a phone, like a page in a printed catalogue.
                            'aspect-[4/5] max-sm:-mx-5 max-sm:rounded-none sm:aspect-[4/3] lg:aspect-auto lg:min-h-0 lg:flex-1'
                          : fitted
                            ? 'lg:aspect-auto lg:min-h-0 lg:flex-1'
                            : undefined
                      }
                      sizes={
                        wide
                          ? feature
                            ? '(min-width: 1024px) 38vw, 100vw'
                            : '(min-width: 1024px) 18vw, (min-width: 640px) 31vw, 50vw'
                          : feature
                            ? '(min-width: 1024px) 46vw, 100vw'
                            : '(min-width: 1024px) 22vw, 50vw'
                      }
                    />
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </div>
  );
}
