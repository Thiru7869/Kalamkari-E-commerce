import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { OrderSlip } from '@/components/enhancements/order-slip';
import { GiftTag } from '@/components/enhancements/gift-tag';
import { orderSlip } from '@/content/enhancements';
import { paymentStatusLabel } from '@/lib/orders';
import { formatDate, formatPrice } from '@/lib/utils';
import { OrderDetail } from '@/components/orders/order-detail';
import { Button } from '@/components/ui/button';
import { hasOrderAccess } from '@/lib/order-access';
import { site } from '@/content/site';

export const metadata: Metadata = {
  title: 'Order confirmed',
  robots: { index: false, follow: false },
};

type Params = Promise<{ number: string }>;

export default async function ConfirmationPage({ params }: { params: Params }) {
  const { number } = await params;

  const order = await prisma.order.findUnique({
    where: { number: number.toUpperCase() },
    include: { items: true, events: { orderBy: { createdAt: 'desc' } } },
  });

  if (!order) notFound();

  // An order number alone must not expose an address and phone number. The
  // reader is either signed in as the purchaser, an admin, or holding the
  // httpOnly grant this browser was given at checkout. The email address is
  // deliberately no longer accepted from the URL — see lib/order-access.ts.
  const session = await auth();
  const isOwner =
    (session?.user?.id && order.userId === session.user.id) ||
    session?.user?.role === 'ADMIN' ||
    (await hasOrderAccess(order.number));

  if (!isOwner) notFound();

  return (
    <div className="container section-y">
      <div className="mx-auto max-w-2xl text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h1 className="mt-5 text-display-lg">Thank you</h1>
        <p className="mt-4 text-body-lg text-muted-foreground">
          Your order is with the store in {site.location.town}.{' '}
          {order.paymentStatus === 'PENDING' && order.paymentMethod === 'RAZORPAY'
            ? 'A confirmation goes out as soon as the payment clears.'
            : `We have sent a confirmation to ${order.email}.`}
        </p>
        <p className="tabular mt-6 inline-block rounded-sm border border-border bg-card px-5 py-3 font-display text-xl">
          {order.number}
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Keep this reference — it is all you need to track the order.
        </p>

        {order.paymentMethod === 'COD' && (
          <p className="mx-auto mt-6 max-w-md rounded-sm bg-muted p-4 text-sm leading-relaxed text-muted-foreground">
            You have chosen cash on delivery. Someone from the store will call you on the
            number you gave to confirm before anything is dispatched.
          </p>
        )}
      </div>

      <div className="mt-14">
        <OrderDetail order={order} />
      </div>

      {order.status !== 'CANCELLED' && (
        <section className="mx-auto mt-14 max-w-4xl border-t border-border pt-10" aria-labelledby="slip-heading">
          <div className="grid items-start gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-12">
            {/* On a phone: heading, slip, tag. From md the slip stands to the left of both. */}
            <div className="md:col-start-2 md:row-start-1">
              <h2 id="slip-heading" className="text-display-sm">{orderSlip.heading}</h2>
              <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">{orderSlip.lead}</p>
            </div>
            <div className="md:col-start-1 md:row-span-2 md:row-start-1">
              <OrderSlip
                order={order.number}
                date={formatDate(order.placedAt)}
                items={order.items.map((item) => ({
                  id: item.id,
                  name: item.name,
                  quantity: item.quantity,
                  amount: formatPrice(item.price * item.quantity),
                }))}
                rows={[
                  { label: orderSlip.subtotal, value: formatPrice(order.subtotal) },
                  {
                    label: orderSlip.shipping,
                    value: order.shipping === 0 ? orderSlip.included : formatPrice(order.shipping),
                  },
                ]}
                total={{ label: orderSlip.total, value: formatPrice(order.total) }}
                payment={
                  paymentStatusLabel(order.paymentStatus) ??
                  (order.paymentMethod === 'COD' ? orderSlip.payment.COD : orderSlip.payment.pending)
                }
              />
            </div>
            <div className="min-w-0 md:col-start-2 md:row-start-2">
              <GiftTag orderNumber={order.number} />
            </div>
          </div>
        </section>
      )}

      <div className="mt-14 flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild size="lg" variant="outline">
          <Link href="/shop">Keep looking</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={`/orders/track?number=${order.number}`}>Track this order</Link>
        </Button>
      </div>
    </div>
  );
}
