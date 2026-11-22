import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { ProductForm, emptyProductValues } from '@/components/admin/product-form';

export const metadata: Metadata = {
  title: 'New piece',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  // Must precede every query — see lib/require-admin.ts.
  await requireAdmin();

  const [categories, fabrics, motifs, dyes] = await Promise.all([
    prisma.category.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    prisma.fabric.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    prisma.motif.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    prisma.dye.findMany({ orderBy: { position: 'asc' }, select: { name: true } }),
  ]);

  return (
    <>
      <p className="text-sm">
        <Link
          href="/admin/products"
          className="inline-flex min-h-[2.75rem] items-center text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← Catalogue
        </Link>
      </p>
      <h1 className="mt-1 text-display-md">New piece</h1>
      <div className="mt-6 max-w-3xl">
        <ProductForm
          mode="create"
          values={emptyProductValues}
          categories={categories}
          fabrics={fabrics}
          motifs={motifs}
          dyeNames={dyes.map((d) => d.name)}
          hasImages={false}
        />
      </div>
    </>
  );
}
