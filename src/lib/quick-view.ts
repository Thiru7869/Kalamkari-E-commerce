import { primaryImage, toList } from '@/lib/serialize';
import type { ProductCardData } from '@/lib/queries';

/**
 * What the quick view shows. Plain strings and numbers only: it crosses the
 * data cache and the network as JSON. Safe to import from the browser (the
 * query types are erased).
 */
export type QuickViewPiece = {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  image: string;
  category: string | null;
  artisan: string | null;
  craftDays: number | null;
  summary: string | null;
  stock: number;
  fabric: string | null;
  rating: { average: number; count: number } | null;
  /** Up to four photographs. */
  images: string[];
  /** The description's first paragraph. */
  description: string;
  dyes: string[];
  dimensions: string | null;
  motifs: string[];
  /** On this visitor's wishlist. Absent until a read has said. */
  saved?: boolean;
};

/** The columns the quick view needs beyond a product card. */
export const quickViewDetailSelect = {
  description: true,
  naturalDyes: true,
  dimensions: true,
  motifs: { select: { motif: { select: { name: true } } } },
} as const;

export type QuickViewDetailRow = {
  description: string;
  naturalDyes: string;
  dimensions: string | null;
  motifs: { motif: { name: string } }[];
};

export function toQuickViewDetail(row: QuickViewDetailRow) {
  return {
    // The first paragraph; the product page has the rest.
    description: row.description.split(/\n\s*\n/)[0]?.trim() ?? '',
    dyes: toList(row.naturalDyes),
    dimensions: row.dimensions,
    motifs: row.motifs.map((m) => m.motif.name),
  };
}

/** Everything a card already holds; the detail fields stay empty until read. */
export function cardToQuickView(p: ProductCardData): QuickViewPiece {
  const image = primaryImage(p.images);
  const images = toList(p.images).slice(0, 4);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    image,
    category: p.category?.name ?? null,
    artisan: p.artisan,
    craftDays: p.craftDays,
    summary: p.summary,
    stock: p.stock,
    fabric: p.fabric?.name ?? null,
    rating: p.ratingCount > 0 ? { average: p.ratingSum / p.ratingCount, count: p.ratingCount } : null,
    images: images.length > 0 ? images : [image],
    description: '',
    dyes: [],
    dimensions: null,
    motifs: [],
  };
}
