import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatPrice } from '@/lib/utils';
import { statusLabel } from '@/lib/orders';

export const metadata: Metadata = {
  title: 'Customer',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AdminCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  // Must precede every query — see lib/require-admin.ts.
  await requireAdmin();

  const { id } = await params;

  // Read-only, and only the columns shown: no sessions, accounts or tokens.
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
      addresses: {
        orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          fullName: true,
          phone: true,
          line1: true,
          line2: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
          isDefault: true,
        },
      },
      orders: {
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        take: 50,
        select: { id: true, number: true, status: true, placedAt: true, total: true },
      },
      _count: { select: { orders: true, reviews: true, wishlist: true } },
    },
  });
  if (!user) notFound();

  return (
    <>
      <p className="text-sm">
        <Link
          href="/admin/customers"
          className="inline-flex min-h-[2.75rem] items-center text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← Customers
        </Link>
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-display-md">{user.name || user.email || 'Unnamed customer'}</h1>
        {user.role === 'ADMIN' && <Badge variant="outline">Admin</Badge>}
      </div>

      <dl className="mt-6 grid max-w-3xl gap-4 rounded-sm border border-border bg-background p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd className="mt-0.5 break-all">{user.email ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Phone</dt>
          <dd className="mt-0.5">{user.phone ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Joined</dt>
          <dd className="mt-0.5">{formatDate(user.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Activity</dt>
          <dd className="mt-0.5">
            {user._count.orders} {user._count.orders === 1 ? 'order' : 'orders'} · {user._count.reviews}{' '}
            {user._count.reviews === 1 ? 'review' : 'reviews'} · {user._count.wishlist} saved
          </dd>
        </div>
      </dl>

      <h2 className="mt-10 font-display text-xl">Saved addresses</h2>
      {user.addresses.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">None saved.</p>
      ) : (
        <ul className="mt-3 grid max-w-3xl gap-3 sm:grid-cols-2">
          {user.addresses.map((a) => (
            <li key={a.id} className="rounded-sm border border-border bg-background p-4 text-sm">
              {a.isDefault && <Badge variant="outline">Default</Badge>}
              <p className="mt-1 font-medium">{a.fullName}</p>
              <p className="text-muted-foreground">
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ''}
                <br />
                {a.city}, {a.state} {a.postalCode}
                <br />
                {a.country} · {a.phone}
              </p>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 font-display text-xl">Orders</h2>
      {user.orders.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No orders on this account.</p>
      ) : (
        <div className="relative mt-3 max-w-3xl overflow-x-auto rounded-sm border border-border bg-background">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th scope="col" className="px-4 py-3 font-medium">Reference</th>
                <th scope="col" className="px-4 py-3 font-medium">Placed</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {user.orders.map((order) => (
                <tr key={order.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${order.number}`}
                      className="tabular -my-3 inline-flex min-h-[2.75rem] items-center font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {order.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(order.placedAt)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={order.status === 'CANCELLED' ? 'muted' : 'default'}>
                      {statusLabel(order.status)}
                    </Badge>
                  </td>
                  <td className="tabular px-4 py-3 text-right">{formatPrice(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {user._count.orders > user.orders.length && (
        <p className="mt-2 text-sm text-muted-foreground">Showing the latest {user.orders.length} orders.</p>
      )}
    </>
  );
}
