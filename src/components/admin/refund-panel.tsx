'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  recordManualRefundAction,
  retryRefundAction,
  startRefund,
} from '@/app/actions/admin-refunds';
import { formatPrice, paiseToRupeeField } from '@/lib/utils';

export type RefundRowView = {
  id: string;
  amount: number;
  status: string;
  reason: string;
  reference: string | null;
  failureReason: string | null;
  createdAt: string;
  /** Pending, never reached Razorpay: safe to send again. */
  retryable: boolean;
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pending',
  PROCESSED: 'Sent',
  FAILED: 'Failed',
  MANUAL: 'Paid by the store',
};

/**
 * Refunds on one order: what was paid, what has gone back, what is on its way,
 * what may still be refunded — and the controls to start one.
 *
 * Every figure arrives in paise and is shown through `formatPrice`; the only
 * thing typed here is the amount to refund, in rupees, which the server converts
 * once and checks against the database. Nothing on this panel is authority:
 * disabling a button only avoids a pointless request.
 */
export function RefundPanel({
  orderNumber,
  paid,
  refunded,
  pending,
  remaining,
  canUseRazorpay,
  refundDue,
  rows,
  returnRequestId,
}: {
  orderNumber: string;
  paid: number;
  refunded: number;
  pending: number;
  remaining: number;
  /** Online payment through Razorpay, with Razorpay configured here. */
  canUseRazorpay: boolean;
  /** The order was cancelled or returned and money is still owed. */
  refundDue: boolean;
  rows: RefundRowView[];
  returnRequestId?: string;
}) {
  const [amount, setAmount] = useState(remaining > 0 ? paiseToRupeeField(remaining) : '');
  const [reason, setReason] = useState(returnRequestId ? 'Return' : '');
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [busy, startTransition] = useTransition();
  const router = useRouter();

  const run = (work: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    startTransition(async () => {
      const result = await work();
      if (!result.ok) {
        toast.error(result.error ?? 'That did not work.');
      } else {
        toast.success(result.message ?? 'Done.');
        setNote('');
        setReference('');
      }
      router.refresh();
    });

  const base = { orderNumber, amount, reason, note, returnRequestId };

  return (
    <section aria-labelledby="refund-heading" className="rounded-sm border border-border bg-background p-5 md:p-6">
      <h2 id="refund-heading" className="font-display text-lg">
        Refunds
      </h2>

      {refundDue && remaining > 0 && (
        <p className="mt-3 rounded-sm border border-myrobalan-500/40 bg-myrobalan-100 p-3 text-sm leading-relaxed text-myrobalan-900 dark:bg-myrobalan-950 dark:text-myrobalan-100">
          Money is owed back on this order. {formatPrice(remaining)} has not been refunded yet.
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        {[
          ['Paid', paid],
          ['Refunded', refunded],
          ['On its way', pending],
          ['Can still refund', remaining],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular mt-0.5 font-medium">{formatPrice(value as number)}</dd>
          </div>
        ))}
      </dl>

      {rows.length > 0 && (
        <ul className="mt-6 divide-y divide-border/60 border-y border-border/60 text-sm">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="tabular font-medium">
                  {formatPrice(row.amount)}{' '}
                  <Badge variant={row.status === 'FAILED' ? 'muted' : 'outline'} className="ml-1">
                    {STATUS_LABEL[row.status] ?? row.status}
                  </Badge>
                </p>
                <p className="mt-0.5 break-words text-muted-foreground">
                  {row.reason}
                  {row.reference ? ` · ref ${row.reference}` : ''}
                  {row.failureReason ? ` · ${row.failureReason}` : ''}
                </p>
              </div>
              {row.retryable && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => retryRefundAction(orderNumber, row.id))}
                >
                  Send again
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {remaining > 0 ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="refund-amount">Amount to refund (₹)</Label>
            <Input
              id="refund-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1.5"
              autoComplete="off"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Up to {formatPrice(remaining)}. Less than that if the store is keeping something back, such as return postage.
            </p>
          </div>
          <div>
            <Label htmlFor="refund-reason">Reason</Label>
            <Input
              id="refund-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5"
              maxLength={300}
            />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="refund-note">Internal note (optional)</Label>
            <Textarea
              id="refund-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="mt-1.5"
            />
          </div>

          {canUseRazorpay && (
            <div className="md:col-span-2">
              <Button disabled={busy} onClick={() => run(() => startRefund(base))}>
                {busy ? 'Working…' : 'Refund through Razorpay'}
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">
                Goes back to the way the customer paid. The customer is emailed when it starts and again when Razorpay confirms it.
              </p>
            </div>
          )}

          <div className="md:col-span-2">
            <h3 className="font-display text-base">Paid by the store directly</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              For cash orders, or money you have already sent yourself. Record it only after the money has moved.
            </p>
            <Label htmlFor="refund-reference" className="mt-3 block">
              Reference (transfer or UPI id)
            </Label>
            <Input
              id="refund-reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="mt-1.5 md:max-w-sm"
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              variant="outline"
              className="mt-3"
              disabled={busy || reference.trim().length < 3}
              onClick={() => run(() => recordManualRefundAction({ ...base, reference }))}
            >
              Record manual refund
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          {paid === 0
            ? 'Nothing has been paid on this order, so there is nothing to refund.'
            : 'Everything paid has been refunded, or is on its way.'}
        </p>
      )}
    </section>
  );
}
