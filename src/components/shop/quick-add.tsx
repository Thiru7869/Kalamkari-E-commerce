'use client';

import { Loader2, ShoppingBag } from 'lucide-react';
import { useAddToCart } from '@/components/shop/add-to-cart';
import { cn } from '@/lib/utils';

/**
 * "Add to bag" on a shop card, for a buyer who has already decided.
 *
 * It sits above the card's stretched link (`relative z-10`, as the wishlist
 * heart does), so pressing it adds the piece rather than opening its page.
 * The word is always there from `sm`; on a narrow phone card it is the bag
 * icon with the same name read out, at a 44px touch size.
 */
export function QuickAdd({
  productId,
  productName,
  wide = false,
  iconOnly = false,
  className,
}: {
  /** The bag alone at every width; the name is still read out. */
  iconOnly?: boolean;
  productId: string;
  productName: string;
  /** The feature plate's full-width button. */
  wide?: boolean;
  className?: string;
}) {
  const { add, pending } = useAddToCart(productId);

  return (
    <button
      type="button"
      data-cart-add
      onClick={() => add(1)}
      disabled={pending}
      className={cn(
        'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-sm text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-70',
        wide
          ? 'h-11 bg-primary px-5 text-primary-foreground hover:bg-chay-700'
          : iconOnly
            ? 'h-10 w-10 rounded-full border border-border bg-background text-foreground hover:border-primary hover:bg-primary hover:text-primary-foreground [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11'
            : 'h-9 min-w-9 border border-border bg-background px-2.5 text-foreground hover:border-primary hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11',
        className,
      )}
    >
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
      )}
      <span className={wide ? undefined : iconOnly ? 'sr-only' : 'max-sm:sr-only'}>
        {pending ? 'Adding…' : 'Add to bag'}
      </span>
      <span className="sr-only">: {productName}</span>
    </button>
  );
}
