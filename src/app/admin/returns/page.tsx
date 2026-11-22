import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { Badge } from '@/components/ui/badge';
import { AdminPager } from '@/components/admin/list-controls';
import { adminListHref, pageWindow, parseAdminList } from '@/lib/admin-list';
import { RETURN_STATUSES, returnLabel } from '@/lib/returns';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Returns',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminReturnsPage({ searchParams }: { searchParams: Search }) {
  // Must precede every query — see lib/require-admin.ts.
  await requireAdmin();

  const state = parseAdminList(await searchParams, 'status');
  const filter = state.filter && (RETURN_STATUSES as readonly string[]).includes(state.filter) ? state.filter : undefined;

  const where = filter ? { status: filter } : {};
  const total = await prisma.returnRequest.count({ where });
  const window = pageWindow(state.page, total);
  if (window.outOfRange) {
    redirect(adminListHref('/admin/returns', { q: '', page: window.page, filter: { key: 'status', value: filter } }));
  }

  const returns = await prisma.returnRequest.findMany({
    where,
    orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
    skip: window.skip,
    take: window.take,
    select: {
      id: true,
      status: true,
      reason: true,
      requestedAt: true,
      order: { select: { number: true, shipName: true } },
    },
  });

  const chip = (active: boolean) =>
    `inline-flex h-11 items-center rounded-sm border px-3 text-sm transition-colors ${
      active ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
    }`;

  return (
    <>
      <h1 className="text-display-md">Returns</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Requests from customers whose order has been delivered. Nothing here is decided automatically.
      </p>

      <nav aria-label="Filter by status" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link href="/admin/returns" aria-current={!filter ? 'page' : undefined} className={chip(!filter)}>
              All
            </Link>
          </li>
          {RETURN_STATUSES.map((s) => (
            <li key={s}>
              <Link
                href={adminListHref('/admin/returns', { q: '', filter: { key: 'status', value: s } })}
                aria-current={filter === s ? 'page' : undefined}
                className={chip(filter === s)}
              >
                {returnLabel(s)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {returns.length === 0 ? (
        <p className="mt-8 rounded-sm border border-border bg-background p-10 text-center text-muted-foreground">
          {filter ? `No returns that are ${returnLabel(filter).toLowerCase()}.` : 'No return requests yet.'}
        </p>
      ) : (
        <div className="relative mt-8 overflow-x-auto rounded-sm border border-border bg-background">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th scope="col" className="px-4 py-3 font-medium">Order</th>
                <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                <th scope="col" className="px-4 py-3 font-medium">Reason</th>
                <th scope="col" className="px-4 py-3 font-medium">Asked</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/returns/${r.id}`}
                      className="tabular -my-3 inline-flex min-h-[2.75rem] items-center font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {r.order.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{r.order.shipName}</td>
                  <td className="max-w-xs px-4 py-3 text-muted-foreground">
                    <span className="line-clamp-2">{r.reason}</span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(r.requestedAt)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={r.status === 'REJECTED' || r.status === 'CLOSED' ? 'muted' : 'default'}>
                      {returnLabel(r.status)}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminPager
        basePath="/admin/returns"
        page={window.page}
        pages={window.pages}
        total={total}
        noun="returns"
        q=""
        filter={{ key: 'status', value: filter }}
      />
    </>
  );
}
