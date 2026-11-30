'use client';

import { useActionState, useTransition, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { deleteMyAccount } from '@/app/actions/account';
import { initialFormState } from '@/lib/form-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldError } from '@/components/forms/field-error';

/**
 * A copy of what the store holds, and the way to have the account erased.
 *
 * The export is a plain link to a route handler (a download, not a page), so it
 * works without script. Deletion sits behind a native disclosure so it is not
 * one stray click from the sign-out button, and then asks for the email to be
 * retyped. The wording says what is kept: a promise to delete "everything" that
 * left the order records out would be untrue.
 */
export function YourData({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(deleteMyAccount, initialFormState);
  const [, startTransition] = useTransition();

  // Submitted through a transition, not `action={…}`: React 19 resets an
  // uncontrolled form once its action finishes, which emptied the field the
  // moment a mismatch came back. Here the person keeps what they typed and can
  // correct one character. Deletion therefore needs script, which this
  // component has anyway; the download above does not.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <div className="mt-6 flex max-w-lg flex-col gap-8">
      <div>
        <h3 className="font-display text-lg">Download your data</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your details, addresses, orders, wishlist, reviews, custom design requests and
          enquiries, as one file.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <a href="/account/export" download>
            <Download aria-hidden="true" />
            Download my data
          </a>
        </Button>
      </div>

      <details className="rounded-sm border border-border p-4 open:border-destructive/40">
        <summary className="flex min-h-11 cursor-pointer items-center font-display text-lg">
          Delete your account
        </summary>
        <div className="mt-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            This removes your sign-in, saved addresses, wishlist, bag, reviews and newsletter
            subscription. It cannot be undone. Records of orders you have placed, and of any
            custom design you asked for, are kept for accounting and in case of a dispute; they are
            no longer linked to an account. You can delete your account once nothing is still
            on its way to you.
          </p>

          <form method="post" onSubmit={submit} className="mt-5">
            <Label htmlFor="delete-confirm-email" required>
              Type {email} to confirm
            </Label>
            <Input
              id="delete-confirm-email"
              name="confirmEmail"
              type="email"
              required
              autoComplete="off"
              spellCheck={false}
              className="mt-1.5"
              aria-invalid={Boolean(state.errors?.confirmEmail)}
              aria-describedby={state.errors?.confirmEmail ? 'delete-confirm-error' : undefined}
            />
            <FieldError id="delete-confirm-error" message={state.errors?.confirmEmail} />

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending ? 'Deleting…' : 'Delete my account'}
              </Button>
              {state.status === 'error' && state.message && !state.errors?.confirmEmail && (
                <p role="alert" className="text-sm text-destructive">
                  {state.message}
                </p>
              )}
            </div>
          </form>
        </div>
      </details>
    </div>
  );
}
