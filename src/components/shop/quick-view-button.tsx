'use client';

import { useContext } from 'react';
import { Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import { QuickViewContext } from './quick-view-context';

/**
 * The card's way into the quick view. It renders nothing outside a
 * `QuickViewProvider`, so cards elsewhere are unchanged.
 *
 * Where a pointer can hover it is a labelled bar at the foot of the photograph,
 * shown on hover and keyboard focus. Everywhere else it is a round 44px button,
 * always visible, at the bottom right (the wishlist heart keeps the top). It
 * sits above the card's stretched link, so the rest of the card still opens the
 * product page. Nothing opens on hover alone.
 */
export function QuickViewButton({
  productId,
  productName,
  inset = false,
}: {
  productId: string;
  productName: string;
  /** Clear of a framed plate's corner ornaments. */
  inset?: boolean;
}) {
  const controls = useContext(QuickViewContext);
  if (!controls) return null;

  return (
    <button
      type="button"
      data-quick-view
      aria-haspopup="dialog"
      onClick={(e) => controls.open(productId, e.currentTarget)}
      onPointerEnter={controls.prepare}
      onFocus={controls.prepare}
      className={cn(
        'absolute z-10 inline-flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-background/90 text-sm font-medium text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.18)] backdrop-blur-sm',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        inset ? 'bottom-5 right-5' : 'bottom-2 right-2',
        '[@media(hover:hover)]:h-9 [@media(hover:hover)]:rounded-btn [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition-[opacity,background-color] [@media(hover:hover)]:duration-swift [@media(hover:hover)]:hover:bg-background [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100 motion-reduce:transition-none',
        inset
          ? '[@media(hover:hover)]:left-5 [@media(hover:hover)]:w-auto'
          : '[@media(hover:hover)]:left-2 [@media(hover:hover)]:w-auto',
      )}
    >
      <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="sr-only [@media(hover:hover)]:not-sr-only">Quick view</span>
      <span className="sr-only">: {productName}</span>
    </button>
  );
}
