'use client';

import { useTransition, type FormEvent } from 'react';

/**
 * Submit a server-action form without React 19 emptying it afterwards.
 *
 * `<form action={formAction}>` resets every uncontrolled field once the action
 * finishes — including when it finishes with a validation error. A visitor who
 * mistyped one phone number came back to an empty form: the whole checkout
 * address, a written review, a contact message. `tsc`, the tests and the build
 * all passed; it was found in a browser.
 *
 * Submitting through a transition runs the same action with the same `FormData`
 * and the same `useActionState` result, and leaves the fields alone. The caller
 * takes `pending` from `useActionState`'s third value — `useFormStatus` only
 * reports on `action={…}` forms, so it would read `false` here.
 *
 * Needs script, which these forms already need. A form that wants to clear
 * itself after success should unmount or `reset()` explicitly.
 */
export function useRetainedSubmit(
  formAction: (data: FormData) => void,
  /** Adjust the data before it is sent, e.g. to take out files sent separately. */
  prepare?: (data: FormData) => void,
) {
  const [, startTransition] = useTransition();

  return function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    prepare?.(data);
    startTransition(() => formAction(data));
  };
}
