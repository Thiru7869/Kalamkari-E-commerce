
import * as React from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({
  className,
  warm = false,
  ...props
}: React.ComponentProps<'div'> & {
  /**
   * The home page's cloth-toned placeholder: the myrobalan ground rather than
   * grey, and a slower, softer sweep (2.4s rather than 1.8s) so it reads as
   * cloth waiting rather than a dashboard loading. Under reduced motion it is
   * a still tint. Off by default; every other skeleton is unchanged.
   */
  warm?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-sm',
        warm ? 'bg-cotton-200 dark:bg-muted' : 'bg-muted',
        className,
      )}
      aria-hidden="true"
      {...props}
    >
      <div
        className={cn(
          'absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent to-transparent',
          warm
            ? 'via-cotton-50/70 motion-safe:animate-[shimmer_2.4s_cubic-bezier(0.4,0,0.2,1)_infinite] dark:via-foreground/[0.05]'
            : 'animate-shimmer via-foreground/[0.06]',
        )}
      />
    </div>
  );
}
