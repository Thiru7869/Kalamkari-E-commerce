'use client';

import { useActionState, useRef, useState } from 'react';
import { TouchCancel } from '@/components/enhancements/touch-cancel';
import { useRetainedSubmit } from '@/components/forms/use-retained-submit';
import { cancelOrder, requestReturn } from '@/app/actions/account';
import { cancelGuestOrder, requestGuestReturn } from '@/app/actions/guest-orders';
import { initialFormState, type FormState } from '@/lib/form-state';
import { RETURN_DESCRIPTIONS, isOpenReturn, returnLabel, type ReturnStatus } from '@/lib/returns';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldError } from '@/components/forms/field-error';

function ConfirmButton({
  label,
  pendingLabel,
  pending,
}: {
  label: string;
  pendingLabel: string;
  pending: boolean;
}) {
  return (
    <Button type="submit" variant="outline" disabled={pending}>
      {pending ? pendingLabel : label}
    </Button>
  );
}

/**
 * What a customer can still do to an order themselves.
 *
 * Cancellation is offered only while nothing has been drawn. Once the piece is
 * in production, weeks of one person's hand are already committed, so the
 * button becomes a conversation instead — which is also what a delivered order
 * gets, because hand-painted work has no returnable-condition checklist a form
 * could apply.
 *
 * `guest` switches to the actions for an order placed without an account, used
 * on the tracking page; those check the signed order cookie instead of a
 * session (`guest-orders.ts`). Everything the customer sees is the same.
 */
export function OrderActions({
  number,
  status,
  returnStatus,
  returnWindowOpen,
  returnWindowDays,
  guest = false,
}: {
  number: string;
  guest?: boolean;
  status: string;
  /** The latest return on this order, if any. */
  returnStatus?: string | null;
  /** Delivered, and still inside the store's return window. */
  returnWindowOpen?: boolean;
  returnWindowDays?: number;
}) {
  const cancellable = status === 'PENDING' || status === 'CONFIRMED';
  if (cancellable) return <CancelForm number={number} action={guest ? cancelGuestOrder : cancelOrder} />;
  if (status !== 'DELIVERED') return null;

  const live = returnStatus ? isOpenReturn(returnStatus) : false;

  return (
    <div>
      {returnStatus && (
        <p role="status" className="mt-4 text-sm leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Return: {returnLabel(returnStatus)}.</span>{' '}
          {RETURN_DESCRIPTIONS[returnStatus as ReturnStatus]}
        </p>
      )}
      {!live && returnWindowOpen && (
        <ReturnForm number={number} action={guest ? requestGuestReturn : requestReturn} />
      )}
      {!live && !returnWindowOpen && !returnStatus && (
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Returns can be opened within {returnWindowDays} days of delivery, and that time has passed. If something
          is wrong, please write to us.
        </p>
      )}
    </div>
  );
}

type OrderFormAction = (prev: FormState, data: FormData) => Promise<FormState>;

function CancelForm({ number, action }: { number: string; action: OrderFormAction }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const submit = useRetainedSubmit(formAction);
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  if (state.status === 'success') {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {state.message}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex min-h-[2.75rem] items-center text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Cancel this order
      </button>
    );
  }

  return (
    <form ref={formRef} method="post" onSubmit={submit} className="mt-4 rounded-sm border border-border bg-muted/40 p-4">
      <input type="hidden" name="number" value={number} />

      <p className="text-sm leading-relaxed text-muted-foreground">
        Nothing has been drawn for this order yet, so it can still be cancelled. The
        pieces go straight back into the catalogue.
      </p>

      <div className="mt-4">
        <Label htmlFor={`cancel-reason-${number}`}>Why, if you would like to say</Label>
        <Textarea
          id={`cancel-reason-${number}`}
          name="reason"
          rows={2}
          maxLength={600}
          className="mt-1.5"
          placeholder="Optional — but it is the only way the store finds out."
        />
      </div>

      <TouchCancel formRef={formRef} pending={pending} state={state} />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ConfirmButton label="Cancel the order" pendingLabel="Cancelling…" pending={pending} />
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Keep it
        </Button>
        {state.status === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}

function ReturnForm({ number, action }: { number: string; action: OrderFormAction }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const submit = useRetainedSubmit(formAction);
  const [open, setOpen] = useState(false);

  if (state.status === 'success') {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {state.message}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex min-h-[2.75rem] items-center text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Something is wrong with this order
      </button>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="mt-4 rounded-sm border border-border bg-muted/40 p-4">
      <input type="hidden" name="number" value={number} />

      <p className="text-sm leading-relaxed text-muted-foreground">
        Small variations in line, colour depth and the border repeat are how hand
        painting is identified rather than faults in it. But if a piece arrived damaged,
        or is not what was described, tell us and we will make it right.
      </p>

      <div className="mt-4">
        <Label htmlFor={`return-reason-${number}`} required>
          What is wrong
        </Label>
        <Textarea
          id={`return-reason-${number}`}
          name="reason"
          rows={3}
          required
          maxLength={2000}
          className="mt-1.5"
          aria-invalid={Boolean(state.errors?.reason)}
          aria-describedby={state.errors?.reason ? `return-reason-${number}-error` : undefined}
          placeholder="What arrived, and how it differs from what you expected."
        />
        <FieldError id={`return-reason-${number}-error`} message={state.errors?.reason} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ConfirmButton label="Send to the store" pendingLabel="Sending…" pending={pending} />
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Never mind
        </Button>
        {state.status === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
