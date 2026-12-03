import { FAMILY_LABELS, FAMILY_NOTES } from '@/content/catalogue';
import { getTypeFabricFromPrices, getTypeVarieties } from '@/lib/queries';
import { formatPrice } from '@/lib/utils';
import type { GuideFamily } from './cloth-guide';

/**
 * The cloths with something on sale, across the whole store, by family, for
 * `ClothGuide`. A server module: the guide itself runs in the browser.
 */
export async function getClothGuide(): Promise<GuideFamily[]> {
  const [varieties, fromPrices] = await Promise.all([getTypeVarieties(), getTypeFabricFromPrices()]);
  const order = Object.keys(FAMILY_LABELS);
  const families = [
    ...order.filter((f) => varieties.has(f)),
    ...[...varieties.keys()].filter((f) => !order.includes(f)),
  ];

  return families.map((family) => ({
    family,
    label: FAMILY_LABELS[family] ?? family,
    note: FAMILY_NOTES[family] ?? null,
    cloths: (varieties.get(family) ?? []).map((f) => {
      const from = fromPrices.get(f.id);
      return {
        slug: f.slug,
        name: f.name,
        description: f.description,
        careNote: f.careNote || null,
        count: f._count.products,
        from: from != null ? formatPrice(from) : null,
      };
    }),
  }));
}
