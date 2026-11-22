import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { ProductForm, type ProductFormValues } from '@/components/admin/product-form';
import { ProductImages, type ImageItem } from '@/components/admin/product-images';
import { mediaIdOf } from '@/lib/product-images';
import { toList } from '@/lib/serialize';
import { paiseToRupeeField } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Edit piece',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
};

export default async function EditProductPage({ params, searchParams }: Props) {
  // Must precede every query — see lib/require-admin.ts.
  await requireAdmin();

  const { id } = await params;
  const { created } = await searchParams;

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      motifs: { select: { motifId: true } },
      media: { select: { id: true, alt: true, size: true, width: true, height: true } },
    },
  });
  if (!product) notFound();

  const [categories, fabrics, motifs, dyes] = await Promise.all([
    prisma.category.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    prisma.fabric.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    prisma.motif.findMany({ orderBy: { position: 'asc' }, select: { id: true, name: true } }),
    prisma.dye.findMany({ orderBy: { position: 'asc' }, select: { name: true } }),
  ]);

  const urls = toList(product.images);
  const stored = new Map(product.media.map((m) => [m.id, m]));
  const items: ImageItem[] = urls.map((url) => {
    const row = stored.get(mediaIdOf(url) ?? '');
    return row
      ? { url, id: row.id, alt: row.alt, size: row.size, width: row.width, height: row.height }
      : { url, alt: '' };
  });

  const values: ProductFormValues = {
    name: product.name,
    slug: product.slug,
    summary: product.summary,
    description: product.description,
    categoryId: product.categoryId,
    fabricId: product.fabricId ?? '',
    price: paiseToRupeeField(product.price),
    compareAtPrice: product.compareAtPrice != null ? paiseToRupeeField(product.compareAtPrice) : '',
    stock: product.stock,
    status: product.status as ProductFormValues['status'],
    featured: product.featured,
    masterpiece: product.masterpiece,
    naturalDyes: toList(product.naturalDyes).join('\n'),
    dimensions: product.dimensions ?? '',
    careNotes: toList(product.careNotes).join('\n'),
    craftDays: product.craftDays != null ? String(product.craftDays) : '',
    artisan: product.artisan ?? '',
    motifIds: product.motifs.map((m) => m.motifId),
  };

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

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-display-md">{product.name}</h1>
        {product.status === 'ACTIVE' && (
          <Link
            href={`/product/${product.slug}`}
            className="inline-flex min-h-[2.75rem] items-center text-sm text-primary underline-offset-4 hover:underline"
          >
            View on the site
          </Link>
        )}
      </div>

      {created === '1' && (
        <p role="status" className="mt-4 max-w-3xl rounded-sm border border-border bg-background p-4 text-sm">
          Created as a draft. Add photographs below, then set the visibility to Live.
        </p>
      )}

      <div className="mt-6 grid max-w-3xl gap-6">
        <ProductImages productId={product.id} items={items} />
        <ProductForm
          // A fresh form when the stock changes underneath it (a sale, or an inline edit), so the
          // "stock when opened" value is never stale.
          key={product.stock}
          mode="edit"
          productId={product.id}
          values={values}
          categories={categories}
          fabrics={fabrics}
          motifs={motifs}
          dyeNames={dyes.map((d) => d.name)}
          hasImages={urls.length > 0}
        />
      </div>
    </>
  );
}
