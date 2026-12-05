'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, ShoppingBag } from 'lucide-react';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/button';
import { QuantityStepper } from '@/components/ui/quantity-stepper';
import { addToCart } from '@/app/actions/cart';
import { requestCartDrawer } from '@/components/cart/cart-events';

/**
 * Adding one piece to the bag: the cart call, the error toast, the bag drawer
 * (or a toast where none is mounted) and the refresh. Shared by the product
 * page's button and the shop card's quick add so they cannot drift apart.
 */
export function useAddToCart(productId: string) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const add = (quantity = 1) => {
    startTransition(async () => {
      const result = await addToCart(productId, quantity);
      if (!result.ok) {
        toast.error(result.error);
        // A piece that sold while the page was open: refreshing takes the card
        // out of the grid, so the grid stops offering it.
        router.refresh();
        return;
      }
      if (!requestCartDrawer()) {
        toast.success(result.message ?? 'Added to your bag', {
          action: { label: 'View bag', onClick: () => router.push('/cart') },
        });
      }
      router.refresh();
    });
  };

  return { add, pending };
}

export function AddToCart({
  productId,
  stock,
  className,
  compact = false,
  hideNote = false,
}: {
  /** Leave out the "only one exists" line; the page says it elsewhere. */
  hideNote?: boolean;
  productId: string;
  stock: number;
  className?: string;
  /**
   * Button only: no stepper, no explanatory copy. Used by the sticky phone
   * purchase bar, which adds one piece through this same component so the cart
   * call, the toast and the refresh stay in a single place.
   */
  compact?: boolean;
}) {
  const [quantity, setQuantity] = useState(1);
  const { add, pending } = useAddToCart(productId);

  const soldOut = stock < 1;
  // Nearly everything here is unique, so a stepper would be noise on most pages.
  const showStepper = stock > 1;

  const onAdd = () => add(quantity);

  if (compact) {
    return (
      <Button
        size="lg"
        data-cart-add
        onClick={onAdd}
        disabled={pending || soldOut}
        className={className}
      >
        {soldOut ? (
          'Sold'
        ) : pending ? (
          <>
            <Loader2 className="animate-spin" aria-hidden="true" />
            Adding…
          </>
        ) : (
          <>
            <ShoppingBag aria-hidden="true" />
            Add to bag
          </>
        )}
      </Button>
    );
  }

  if (soldOut) {
    return (
      <div className={className}>
        <Button disabled size="lg" className="w-full">
          Sold
        </Button>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          This piece has found its owner. Nothing here is reprinted.{' '}
          <Link href="/shop" className="text-primary underline underline-offset-4">
            See what is still available
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-3">
        {showStepper && (
          <QuantityStepper value={quantity} onChange={setQuantity} max={stock} disabled={pending} />
        )}
        <Button
          size="lg"
          data-cart-add
          onClick={onAdd}
          disabled={pending}
          className="min-w-[12rem] flex-1"
        >
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Adding…
            </>
          ) : (
            <>
              <ShoppingBag aria-hidden="true" />
              Add to bag
            </>
          )}
        </Button>
      </div>

      {stock === 1 && !hideNote && (
        <p className="mt-2.5 text-xs text-muted-foreground">
          Only one of this exists. It was drawn once, by hand.
        </p>
      )}
    </div>
  );
}
