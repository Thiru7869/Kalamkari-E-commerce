import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { OrderDetail } from '@/components/orders/order-detail';
import { OrderAdminControls } from '@/components/admin/order-admin-controls';
import { RefundPanel, type RefundRowView } from '@/components/admin/refund-panel';
import { statusLabel } from '@/lib/orders';
import { paidAmount, summariseRefunds } from '@/lib/refund-math';
import { isRazorpayConfigured } from '@/lib/payments';
import { returnLabel } from '@/lib/returns';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Order',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Params = Promise<{ number: string }>;

export default async function AdminOrderPage({ params }: { params: Params }) {
  // Must precede every query — see lib/require-admin.ts. Order rows carry a
  // customer's address and phone number, so this one matters most.
  await requireAdmin();

  const { number } = await params;

  const order = await prisma.order.findUnique({
    where: { number: number.toUpperCase() },
    include: {
      items: true,
      events: { orderBy: { createdAt: 'desc' } },
      refunds: { orderBy: { createdAt: 'desc' } },
      returns: { orderBy: { requestedAt: 'desc' }, select: { id: true, status: true, requestedAt: true } },
    },
  });

  if (!order) notFound();

  const paid = paidAmount(order);
  const summary = summariseRefunds(paid, order.refunds);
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
  // Money is owed when a paid order was cancelled, or a payment arrived for one
  // that already was, and not all of it has gone back.
  const refundDue =
    summary.remaining > 0 &&
    (order.status === 'CANCELLED' || ['REFUND_PENDING', 'LATE_PAID'].includes(order.paymentStatus));

  return (
    <>
      <Link
        href="/admin/orders"
        className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All orders
      </Link>

      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="tabular text-display-md">{order.number}</h1>
          <p className="mt-1 text-muted-foreground">
            {order.shipName} · {order.email}
            {order.phone && ` · ${order.phone}`}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">{statusLabel(order.status)}</p>
      </div>

      <div className="mt-8 rounded-sm border border-border bg-background p-5 md:p-6">
        <OrderAdminControls
          orderNumber={order.number}
          currentStatus={order.status}
          courier={order.courier ?? ''}
          trackingNumber={order.trackingNumber ?? ''}
        />
      </div>

      {order.returns.length > 0 && (
        <p className="mt-6 text-sm">
          Return:{' '}
          {order.returns.map((r) => (
            <Link
              key={r.id}
              href={`/admin/returns/${r.id}`}
              className="inline-flex min-h-[2.75rem] items-center text-primary underline underline-offset-4"
            >
              {returnLabel(r.status)} · asked {formatDate(r.requestedAt)}
            </Link>
          ))}
        </p>
      )}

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
          refundDue={refundDue}
          rows={rows}
        />
      </div>

      <div className="mt-10 rounded-sm border border-border bg-background p-5 md:p-6">
        <OrderDetail order={order} />
      </div>
    </>
  );
}
