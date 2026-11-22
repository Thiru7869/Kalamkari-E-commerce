import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { Badge } from '@/components/ui/badge';
import { AdminPager, AdminSearch } from '@/components/admin/list-controls';
import { customerListWhere } from '@/lib/admin-queries';
import { adminListHref, pageWindow, parseAdminList } from '@/lib/admin-list';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Customers',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminCustomersPage({ searchParams }: { searchParams: Search }) {
  // Must precede every query — see lib/require-admin.ts.
  await requireAdmin();

  const { q, page } = parseAdminList(await searchParams);

  const where = customerListWhere(q);

  const total = await prisma.user.count({ where });
  const window = pageWindow(page, total);
  if (window.outOfRange) redirect(adminListHref('/admin/customers', { q, page: window.page }));

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: window.skip,
    take: window.take,
    // Only what the table shows.
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      _count: { select: { orders: true } },
    },
  });

  return (
    <>
      <h1 className="text-display-md">Customers</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        People who have signed in. A guest who checked out without an account appears on their order, not here.
      </p>

      <AdminSearch action="/admin/customers" q={q} label="Search customers" placeholder="Name or email" />

      {users.length === 0 ? (
        <p className="mt-8 rounded-sm border border-border bg-background p-10 text-center text-muted-foreground">
          {q ? `No customers matching “${q}”.` : 'No customers yet.'}
        </p>
      ) : (
        <div className="relative mt-8 overflow-x-auto rounded-sm border border-border bg-background">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                <th scope="col" className="px-4 py-3 font-medium">Joined</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Orders</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/customers/${user.id}`}
                      className="-my-3 inline-flex min-h-[2.75rem] items-center gap-2 font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {user.name || user.email || 'Unnamed'}
                    </Link>
                    {user.role === 'ADMIN' && <Badge variant="outline" className="ml-2">Admin</Badge>}
                    {user.name && user.email && (
                      <span className="block text-xs text-muted-foreground">{user.email}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(user.createdAt)}</td>
                  <td className="tabular px-4 py-3 text-right">{user._count.orders}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminPager
        basePath="/admin/customers"
        page={window.page}
        pages={window.pages}
        total={total}
        noun="customers"
        q={q}
      />
    </>
  );
}
