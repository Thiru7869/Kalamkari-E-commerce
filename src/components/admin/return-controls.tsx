'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { moveReturnAction } from '@/app/actions/admin-refunds';
import { returnLabel, returnTargets } from '@/lib/returns';

/**
 * The next moves on a return. Only the moves the server's table allows from the
 * current state are offered; the server decides regardless.
 */
export function ReturnControls({ returnId, status, savedNote }: { returnId: string; status: string; savedNote: string }) {
  const [note, setNote] = useState(savedNote);
  const [toStock, setToStock] = useState(true);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const targets = returnTargets(status);
  if (targets.length === 0) {
    return <p className="text-sm text-muted-foreground">This return is {returnLabel(status).toLowerCase()}. There is nothing more to do here.</p>;
  }

  const move = (to: string) =>
    startTransition(async () => {
      const result = await moveReturnAction({ returnId, to, adminNote: note, returnToStock: toStock });
      if (!result.ok) toast.error(result.error);
      else toast.success(result.message);
      router.refresh();
    });

  const label: Record<string, string> = {
    APPROVED: 'Approve',
    REJECTED: 'Do not accept',
    RECEIVED: 'Mark as received',
    CLOSED: status === 'APPROVED' ? 'Close without receiving' : 'Close',
  };

  return (
    <div>
      <Label htmlFor="return-note">
        {targets.includes('REJECTED') ? 'Note to the customer (required if you do not accept)' : 'Note (shown to the customer on approval)'}
      </Label>
      <Textarea id="return-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1.5" maxLength={1000} />

      {targets.includes('RECEIVED') && (
        <label className="mt-4 flex min-h-[2.75rem] items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={toStock}
            onChange={(e) => setToStock(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]"
          />
          <span>
            Put the piece back in the catalogue when it is marked received.
            <span className="block text-muted-foreground">Untick if it is damaged or not saleable.</span>
          </span>
        </label>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {targets.map((to) => (
          <Button
            key={to}
            variant={to === 'APPROVED' || to === 'RECEIVED' ? 'default' : 'outline'}
            disabled={pending}
            onClick={() => move(to)}
          >
            {pending ? 'Working…' : label[to] ?? returnLabel(to)}
          </Button>
        ))}
      </div>
    </div>
  );
}
