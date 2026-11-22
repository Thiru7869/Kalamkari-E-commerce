import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { Badge } from '@/components/ui/badge';
import { RefundPanel, type RefundRowView } from '@/components/admin/refund-panel';
import { ReturnControls } from '@/components/admin/return-controls';
import { paidAmount, summariseRefunds } from '@/lib/refund-math';
import { isRazorpayConfigured } from '@/lib/payments';
import { returnLabel, returnWindowEnds } from '@/lib/returns';
import { formatDate, formatPrice } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Return',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AdminReturnPage({ params }: { params: Promise<{ id: string }> }) {
  // Must precede every query — see lib/require-admin.ts.
  await requireAdmin();

  const { id } = await params;
  const request = await prisma.returnRequest.findUnique({
    where: { id },
    include: {
      order: {
        include: {
          items: { select: { id: true, name: true, quantity: true, price: true } },
          refunds: { orderBy: { createdAt: 'desc' } },
        },
      },
    },
  });
  if (!request) notFound();

  const { order } = request;
  const summary = summariseRefunds(paidAmount(order), order.refunds);
  const rows: RefundRowView[] = order.refunds.map((r) => ({
    id: r.id,
    amount: r.amount,
    status: r.status,
    reason: r.reason,
    reference: r.reference,
    failureReason: r.failureReason,
    createdAt: r.createdAt.toISOString(),
    retryable: r.status === 'PENDING' && !r.razorpayRefundId,
  }));
  const windowEnds = returnWindowEnds(order.deliveredAt);

  return (
    <>
      <Link
        href="/admin/returns"
        className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All returns
      </Link>

      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="tabular text-display-md">Return · {order.number}</h1>
          <p className="mt-1 text-muted-foreground">
            {order.shipName} · {order.email}
          </p>
        </div>
        <Badge variant={request.status === 'REJECTED' || request.status === 'CLOSED' ? 'muted' : 'default'}>
          {returnLabel(request.status)}
        </Badge>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-sm border border-border bg-background p-5 md:p-6" aria-labelledby="req-heading">
          <h2 id="req-heading" className="font-display text-lg">
            What the customer said
          </h2>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{request.reason}</p>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Asked</dt>
              <dd>{formatDate(request.requestedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Delivered</dt>
              <dd>{order.deliveredAt ? formatDate(order.deliveredAt) : '—'}</dd>
            </div>
            {windowEnds && (
              <div>
                <dt className="text-muted-foreground">Window ends</dt>
                <dd>{formatDate(windowEnds)}</dd>
              </div>
            )}
            <div>
              <dt className="text-muted-foreground">Order</dt>
              <dd>
                <Link
                  href={`/admin/orders/${order.number}`}
                  className="tabular inline-flex min-h-[2.75rem] items-center text-primary underline underline-offset-4"
                >
                  {order.number} · {formatPrice(order.total)}
                </Link>
              </dd>
            </div>
          </dl>
          <ul className="mt-4 list-disc pl-5 text-sm text-muted-foreground">
            {order.items.map((item) => (
              <li key={item.id}>
                {item.name} × {item.quantity}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-sm border border-border bg-background p-5 md:p-6" aria-labelledby="move-heading">
          <h2 id="move-heading" className="font-display text-lg">
            Decide
          </h2>
          <div className="mt-4">
            <ReturnControls returnId={request.id} status={request.status} savedNote={request.adminNote ?? ''} />
          </div>
          {request.returnToStock && (
            <p className="mt-4 text-sm text-muted-foreground">The piece was put back in the catalogue on receipt.</p>
          )}
        </section>
      </div>

      <div className="mt-6">
        <RefundPanel
          orderNumber={order.number}
          paid={summary.paid}
          refunded={summary.refunded}
          pending={summary.pending}
          remaining={summary.remaining}
          canUseRazorpay={
            order.paymentMethod === 'RAZORPAY' && Boolean(order.razorpayPaymentId) && isRazorpayConfigured()
          }
          refundDue={false}
          rows={rows}
          returnRequestId={request.id}
        />
      </div>
    </>
  );
}
