import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShopView } from '@/components/shop/shop-view';
import { getCategoryBySlug } from '@/lib/queries';
import { shopCategories, site } from '@/content/site';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Params = Promise<{ category?: string[] }>;

/**
 * `/shop` (everything) and `/shop/<category>`. The home page is `/`.
 */
export function generateStaticParams() {
  return shopCategories.map((c) => ({ category: [c.slug] }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { category } = await params;
  const slug = category?.[0];
  if (!slug) {
    return {
      title: 'Shop hand-painted Kalamkari — sarees, dupattas, paintings',
      description: site.description,
      alternates: { canonical: '/shop' },
    };
  }

  const found = await getCategoryBySlug(slug);
  if (!found) return {};
  return {
    title: `${found.name} — hand-painted Kalamkari`,
    description: `${found.tagline} ${found.description}`.slice(0, 300),
    alternates: { canonical: `/shop/${found.slug}` },
  };
}

export default async function ShopCategoryPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { category } = await params;
  const sp = await searchParams;

  if (!category || category.length === 0) return <ShopView searchParams={sp} />;

  // One category deep; anything further is a bad URL.
  if (category.length > 1) notFound();

  return <ShopView categorySlug={category[0]} searchParams={sp} />;
}
