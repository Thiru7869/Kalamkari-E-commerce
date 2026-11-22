'use client';

import { useActionState } from 'react';
import { useRetainedSubmit } from '@/components/forms/use-retained-submit';
import { lookupOrder } from '@/app/actions/track-order';
import { initialFormState } from '@/lib/form-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function Submit({ pending }: { pending: boolean }) {
  return (
    <Button type="submit" size="lg" className="mt-6" disabled={pending}>
      {pending ? 'Looking…' : 'Find my order'}
    </Button>
  );
}

/**
 * Submits to an action, not to the URL: the email address must not end up in
 * history or in a server log. A match redirects to `/orders/track?number=…`, a
 * real page the customer can refresh for as long as the access cookie lasts.
 * `error` is the page's own message for the legacy `?number=&email=` link.
 */
export function TrackOrderForm({
  defaultNumber,
  defaultEmail,
  error,
  className,
}: {
  defaultNumber: string;
  defaultEmail: string;
  error?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(lookupOrder, initialFormState);
  const submit = useRetainedSubmit(formAction);
  const message = state.status === 'error' ? state.message : error;

  return (
    <form method="post" onSubmit={submit} className={className}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="track-number" required>Order reference</Label>
          <Input
            id="track-number"
            name="number"
            required
            defaultValue={defaultNumber}
            placeholder="SVL-2A7F4C"
            autoComplete="off"
            spellCheck={false}
            className="mt-1.5 uppercase"
            aria-invalid={Boolean(message)}
            aria-describedby={message ? 'track-error' : undefined}
          />
        </div>
        <div>
          <Label htmlFor="track-email" required>Email used to order</Label>
          <Input
            id="track-email"
            name="email"
            type="email"
            required
            defaultValue={defaultEmail}
            autoComplete="email"
            inputMode="email"
            className="mt-1.5"
            aria-invalid={Boolean(message)}
          />
        </div>
      </div>

      {message && (
        <p id="track-error" role="alert" className="mt-3 text-sm text-destructive">
          {message}
        </p>
      )}

      <Submit pending={pending} />
    </form>
  );
}
