import { prisma } from '@/lib/prisma';
import { toList } from '@/lib/serialize';

const LIMIT = 9;
/** Catalogue photographs kept in `public/` are portraits of this size. */
const FALLBACK = { width: 600, height: 800 };

/**
 * Up to nine photographs of the pieces that carry a motif, one from each in turn
 * so a single piece does not fill the grid. Sizes for uploaded photographs are
 * read from their rows, without the bytes.
 */
export async function motifPhotos(pieces: { name: string; images: string }[]) {
  const lists = pieces.map((p) => ({ name: p.name, images: toList(p.images) }));
  const picked: { src: string; name: string; at: number }[] = [];
  for (let at = 0; picked.length < LIMIT && lists.some((p) => p.images[at]); at++) {
    for (const p of lists) {
      if (p.images[at] && picked.length < LIMIT) picked.push({ src: p.images[at], name: p.name, at });
    }
  }

  const ids = picked.flatMap((p) => p.src.match(/^\/media\/product\/([^/?]+)/)?.[1] ?? []);
  const rows = ids.length
    ? await prisma.productImage.findMany({ where: { id: { in: ids } }, select: { id: true, width: true, height: true } })
    : [];
  const sizes = new Map(rows.map((r) => [`/media/product/${r.id}`, r]));

  return picked.map((p) => {
    const size = sizes.get(p.src);
    return {
      src: p.src,
      alt: `${p.name}, photograph ${p.at + 1}`,
      caption: p.name,
      width: size?.width ?? FALLBACK.width,
      height: size?.height ?? FALLBACK.height,
    };
  });
}
