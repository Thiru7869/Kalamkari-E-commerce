import 'server-only';

import { revalidatePath, revalidateTag } from 'next/cache';
import { CATALOGUE_TAG } from '@/lib/catalogue-cache';

/**
 * Tell Next what an admin write changed, so the public site shows it without a
 * redeploy.
 *
 * Pages that read the catalogue are either dynamic or statically generated per
 * slug (`/product/[slug]`, `/types/[slug]`…), and a statically generated page
 * only changes when it is revalidated. The `page` type revalidates every slug
 * under a dynamic pattern, which is the right size for a catalogue this small —
 * the alternative is working out exactly which motif and type pages list a
 * piece, and getting it wrong shows a stale price.
 */
export function revalidateCatalogue(product?: { slug: string; categorySlug?: string }) {
  revalidateTag(CATALOGUE_TAG);
  revalidatePath('/');
  revalidatePath('/archive');
  revalidatePath('/sitemap.xml');
  revalidatePath('/collections');
  revalidatePath('/collections/[slug]', 'page');
  revalidatePath('/types/[slug]', 'page');
  revalidatePath('/heritage/colours');
  revalidatePath('/heritage/motifs');
  revalidatePath('/heritage/motifs/[slug]', 'page');
  revalidatePath('/shop/[[...category]]', 'page');
  revalidatePath('/admin/products');
  if (product) {
    revalidatePath(`/product/${product.slug}`);
    if (product.categorySlug) revalidatePath(`/shop/${product.categorySlug}`);
  }
}
