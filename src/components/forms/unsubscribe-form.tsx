'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { unsubscribeByToken } from '@/app/actions/unsubscribe';
import { initialFormState } from '@/lib/form-state';
import { Button } from '@/components/ui/button';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Unsubscribing…' : 'Unsubscribe'}
    </Button>
  );
}

/** A button, not a link that acts on being opened: mail scanners open links. */
export function UnsubscribeForm({ token, maskedEmail }: { token: string; maskedEmail: string }) {
  const [state, formAction] = useActionState(unsubscribeByToken, initialFormState);

  if (state.status === 'success') {
    return (
      <p role="status" className="mt-6 text-body-lg text-muted-foreground">
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} className="mt-6">
      <input type="hidden" name="token" value={token} />
      <p className="text-muted-foreground">
        Stop sending notes from the store to <span className="text-foreground">{maskedEmail}</span>.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Submit />
        {state.status === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
