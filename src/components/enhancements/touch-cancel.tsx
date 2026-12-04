'use client';

import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useMediaQuery } from '@/components/layout/use-media-query';
import { touchCancel } from '@/content/enhancements';
import type { FormState } from '@/lib/form-state';

const SlideToConfirm = dynamic(() => import('@/components/kokonutui/slide-to-confirm'), {
  ssr: false,
  loading: () => <div className="h-14" />,
});

/**
 * A deliberate gesture for cancelling on a touch screen. It submits the form it
 * sits in, so the action, its checks and its messages are the ones the button
 * below uses; the thumb waits for the answer and goes back if it was refused.
 */
export function TouchCancel({
  formRef,
  pending,
  state,
}: {
  formRef: React.RefObject<HTMLFormElement | null>;
  pending: boolean;
  state: FormState;
}) {
  const touch = useMediaQuery('(pointer: coarse)');
  const waiting = useRef<{ done: () => void; refused: () => void; started: boolean } | null>(null);

  useEffect(() => {
    const wait = waiting.current;
    if (!wait) return;
    if (pending) {
      wait.started = true;
    } else if (wait.started) {
      waiting.current = null;
      if (state.status === 'success') wait.done();
      else wait.refused();
    }
  }, [pending, state]);

  if (!touch) return null;

  const confirm = () =>
    new Promise<void>((done, refused) => {
      const form = formRef.current;
      if (!form || pending || !form.reportValidity()) {
        refused();
        return;
      }
      waiting.current = { done, refused: () => refused(), started: false };
      form.requestSubmit();
    });

  return (
    <div className="mt-4">
      <SlideToConfirm
        label={touchCancel.label}
        confirmingLabel={touchCancel.sending}
        doneLabel={touchCancel.done}
        onConfirm={confirm}
        disabled={pending}
        resetAfter={null}
      />
      <p className="mt-2 text-sm text-muted-foreground">{touchCancel.or}</p>
    </div>
  );
}
