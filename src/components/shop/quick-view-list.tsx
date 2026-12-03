import { cardToQuickView } from '@/lib/quick-view';
import type { ProductCardData } from '@/lib/queries';
import { QuickViewProvider } from './quick-view-provider';

/** Wrap a listing's cards in this and each gains a "Quick view" button. */
export function QuickViewList({
  products,
  children,
}: {
  products: ProductCardData[];
  children: React.ReactNode;
}) {
  return <QuickViewProvider pieces={products.map(cardToQuickView)}>{children}</QuickViewProvider>;
}
