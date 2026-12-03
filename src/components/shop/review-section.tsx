'use client';

import { useActionState, useState } from 'react';
import { useRetainedSubmit } from '@/components/forms/use-retained-submit';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { submitReview } from '@/app/actions/forms';
import { initialFormState } from '@/lib/form-state';
import { formatDate, cn } from '@/lib/utils';

type Review = {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  verified: boolean;
  createdAt: Date;
  user: { name: string | null; image: string | null };
};

function Stars({ value, size = 'sm' }: { value: number; size?: 'sm' | 'md' }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5',
            n <= value ? 'fill-myrobalan-500 text-myrobalan-500' : 'text-foreground/20',
          )}
          aria-hidden="true"
        />
      ))}
      <span className="sr-only">{value} out of 5</span>
    </span>
  );
}

function SubmitButton({ pending }: { pending: boolean }) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Posting…' : 'Post review'}
    </Button>
  );
}

/** Why the form is not on offer. Each states the condition, not a refusal. */
const INELIGIBLE_NOTE: Record<string, string> = {
  guest: 'Reviews are written by the person the piece went to. Sign in to write one.',
  'not-purchased':
    'Reviews here come from the person the piece was sent to — there is only ever one of them, which is what makes them worth reading.',
  'already-reviewed': 'You have already written about this piece. Thank you.',
};

export function ReviewSection({
  productId,
  reviews,
  rating,
  count,
  canReview,
  ineligibleReason,
  breakdown,
}: {
  /** Reviews per star, 1 to 5. */
  breakdown?: number[];
  productId: string;
  reviews: Review[];
  rating: number | null;
  count: number;
  canReview: boolean;
  ineligibleReason: 'guest' | 'not-purchased' | 'already-reviewed' | null;
}) {
  const [state, formAction, pending] = useActionState(submitReview, initialFormState);
  const submit = useRetainedSubmit(formAction);
  const [showForm, setShowForm] = useState(false);
  const [selectedRating, setSelectedRating] = useState(5);

  return (
    <section
      id="reviews"
      className="scroll-mt-24 border-t border-border bg-cotton-100 section-y-sm dark:bg-card"
    >
      <div className="mx-auto w-full max-w-[1840px] px-5 sm:px-8">
        <div className="grid items-start gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12">
          <div>
            <div className="flex flex-col items-start gap-4">
          <div>
            <h2 className="text-display-sm">
              {count === 0 ? 'No reviews yet' : `${count} ${count === 1 ? 'review' : 'reviews'}`}
            </h2>
            {rating != null && (
              <div className="mt-2 flex items-center gap-2">
                <Stars value={Math.round(rating)} size="md" />
                <span className="tabular text-sm text-muted-foreground">
                  {rating.toFixed(1)} out of 5
                </span>
              </div>
            )}
          </div>

          {count > 0 && breakdown && (
              <ul aria-label="Reviews by star rating" className="w-full max-w-xs space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const total = breakdown.reduce((a, b) => a + b, 0) || 1;
                  const share = Math.round(((breakdown[n - 1] ?? 0) * 100) / total);
                  return (
                    <li key={n} className="flex items-center gap-2 text-sm">
                      <span className="tabular w-12 text-primary">{n} star</span>
                      <span aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-full bg-foreground/10">
                        <span className="block h-full rounded-full bg-myrobalan-500" style={{ width: `${share}%` }} />
                      </span>
                      <span className="tabular w-10 text-right text-muted-foreground">{share}%</span>
                    </li>
                  );
                })}
              </ul>
            )}

            {canReview && state.status !== 'success' && (
            <Button variant="outline" onClick={() => setShowForm((v) => !v)}>
              {showForm ? 'Cancel' : 'Write a review'}
            </Button>
          )}
        </div>

        {!canReview && ineligibleReason && state.status !== 'success' && (
          <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted-foreground">
            {INELIGIBLE_NOTE[ineligibleReason]}
          </p>
        )}
          </div>
          <div>
            {state.status === 'success' && (
          <p role="status" className="mb-4 rounded-sm border border-border bg-background p-4 text-sm">
            {state.message}
          </p>
        )}

        {reviews.length > 0 ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <li
                key={review.id}
                className="rounded-sm border border-border bg-background p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <Stars value={review.rating} />
                  {review.verified && <Badge variant="muted">Verified purchase</Badge>}
                </div>
                {review.title && (
                  <h3 className="mt-3 font-display text-lg leading-snug">{review.title}</h3>
                )}
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {review.body}
                </p>
                <p className="mt-4 text-xs text-muted-foreground">
                  {review.user.name ?? 'A customer'} · {formatDate(review.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="max-w-xl text-sm text-muted-foreground">
            Nobody has written about this piece yet. If you have bought from the store,
            we would genuinely like to know how the cloth has worn.
          </p>
        )}
          </div>
        </div>

        {canReview && showForm && state.status !== 'success' && (
          <form
            method="post" onSubmit={submit}
            className="mt-8 max-w-xl rounded-sm border border-border bg-background p-5 md:p-6"
          >
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="rating" value={selectedRating} />

            <fieldset>
              <legend className="text-sm font-medium">Your rating</legend>
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSelectedRating(n)}
                    aria-pressed={selectedRating === n}
                    aria-label={`${n} out of 5`}
                    className="rounded-sm p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Star
                      className={cn(
                        'h-7 w-7',
                        n <= selectedRating
                          ? 'fill-myrobalan-500 text-myrobalan-500'
                          : 'text-foreground/25',
                      )}
                    />
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="mt-5">
              <Label htmlFor="review-title">Headline</Label>
              <Input
                id="review-title"
                name="title"
                className="mt-1.5"
                maxLength={120}
                placeholder="Optional"
              />
            </div>

            <div className="mt-4">
              <Label htmlFor="review-body" required>
                Your review
              </Label>
              <Textarea
                id="review-body"
                name="body"
                required
                className="mt-1.5"
                aria-invalid={Boolean(state.errors?.body)}
                aria-describedby={state.errors?.body ? 'review-body-error' : undefined}
                placeholder="What is the cloth like in the hand? How does the colour read in daylight?"
              />
              {state.errors?.body && (
                <p id="review-body-error" className="mt-1.5 text-sm text-destructive">
                  {state.errors.body}
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center gap-4">
              <SubmitButton pending={pending} />
              {state.status === 'error' && (
                <p role="alert" className="text-sm text-destructive">
                  {state.message}
                </p>
              )}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
