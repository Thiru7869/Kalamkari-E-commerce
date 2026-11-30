import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A row of five stars filled to the average, the average itself and the number
 * of reviews, linking to the reviews on the page — the shape every buyer knows
 * from the large marketplaces.
 *
 * Only what is recorded is shown: with no reviews the stars are empty and it
 * says so; nothing is rounded up or invented. The stars are decoration; the
 * link's text carries the figures for a screen reader.
 */
export function StarRating({
  average,
  count,
  href = '#reviews',
  className,
}: {
  /** 0–5, or null when there are no reviews. */
  average: number | null;
  count: number;
  href?: string;
  className?: string;
}) {
  const value = average ?? 0;
  const label =
    count > 0
      ? `Rated ${value.toFixed(1)} out of 5 from ${count} ${count === 1 ? 'review' : 'reviews'}`
      : 'No reviews yet';

  return (
    <a
      href={href}
      className={cn(
        'group inline-flex min-h-[2.25rem] items-center gap-2 rounded-sm text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      {count > 0 && (
        <span aria-hidden="true" className="tabular font-semibold text-foreground">
          {value.toFixed(1)}
        </span>
      )}
      <span aria-hidden="true" className="flex gap-0.5">
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = Math.max(0, Math.min(1, value - i));
          return (
            <span key={i} className="relative h-4 w-4">
              <Star className="absolute inset-0 h-4 w-4 text-myrobalan-500/45" strokeWidth={1.5} />
              {fill > 0 && (
                <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                  <Star className="h-4 w-4 fill-myrobalan-500 text-myrobalan-500" strokeWidth={1.5} />
                </span>
              )}
            </span>
          );
        })}
      </span>
      <span aria-hidden="true" className="text-primary underline-offset-4 group-hover:underline">
        {count > 0 ? `${count} ${count === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}
      </span>
      <span className="sr-only">{label}</span>
    </a>
  );
}
