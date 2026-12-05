'use client';

import dynamic from 'next/dynamic';
import type { SmoothDrawerProps } from '@/components/kokonutui/smooth-drawer';
import { useMediaQuery } from '@/components/layout/use-media-query';
import { checkoutPeek } from '@/content/enhancements';

const SmoothDrawer = dynamic(() => import('@/components/kokonutui/smooth-drawer'), {
  ssr: false,
  loading: () => <div className="h-11" />,
});

/**
 * The order, one tap away from the foot of the checkout on a narrow screen,
 * where the summary has long scrolled out of sight. It reads; it never places
 * or pays for anything.
 */
export function CheckoutPeek(
  props: Pick<SmoothDrawerProps, 'description' | 'items' | 'rows' | 'total'>,
) {
  const narrow = useMediaQuery('(max-width: 1023px)');
  if (!narrow) return null;
  return (
    <SmoothDrawer
      {...props}
      title={checkoutPeek.title}
      triggerLabel={checkoutPeek.trigger}
      closeLabel={checkoutPeek.back}
      detailsLabel={checkoutPeek}
      triggerClassName="mt-6"
    />
  );
}
