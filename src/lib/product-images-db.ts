import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { fromList, toList } from '@/lib/serialize';
import { mediaIdOf, mediaUrl, PRODUCT_IMAGE_LIMITS, type SniffedImage } from '@/lib/product-images';

/**
 * Every change to a piece's photographs, in one place.
 *
 * `Product.images` is the ordered list the public site reads. It may hold legacy
 * `/images/...` paths and `/media/product/<id>` URLs side by side, and these
 * functions are the only code that rewrites it. Each one takes a row lock on the
 * product first, so two uploads, or an upload racing a reorder, are applied one
 * after the other instead of each overwriting the other's list.
 */

type Tx = Prisma.TransactionClient;

export type ImageFailure = 'not-found' | 'limit' | 'last-live' | 'in-orders';
export type ImageResult<T = object> = ({ ok: true } & T) | { ok: false; error: ImageFailure };

type Locked = { urls: string[]; status: string; slug: string; categorySlug: string };

async function lock(tx: Tx, productId: string): Promise<Locked | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE
  `;
  if (rows.length === 0) return null;
  const product = await tx.product.findUniqueOrThrow({
    where: { id: productId },
    select: { images: true, status: true, slug: true, category: { select: { slug: true } } },
  });
  return {
    urls: toList(product.images),
    status: product.status,
    slug: product.slug,
    categorySlug: product.category.slug,
  };
}

/** Write the list back and keep each stored photograph's `position` in step. */
async function writeList(tx: Tx, productId: string, urls: string[]) {
  await tx.product.update({ where: { id: productId }, data: { images: fromList(urls) } });
  for (const [index, url] of urls.entries()) {
    const id = mediaIdOf(url);
    if (id) await tx.productImage.updateMany({ where: { id, productId }, data: { position: index } });
  }
}

type Touched = { slug: string; categorySlug: string };

export async function addProductImage(input: {
  productId: string;
  data: Uint8Array<ArrayBuffer>;
  image: SniffedImage;
  alt: string;
}): Promise<ImageResult<{ id: string; url: string } & Touched>> {
  return prisma.$transaction(async (tx) => {
    const product = await lock(tx, input.productId);
    if (!product) return { ok: false, error: 'not-found' } as const;
    if (product.urls.length >= PRODUCT_IMAGE_LIMITS.maxPerProduct) {
      return { ok: false, error: 'limit' } as const;
    }
    const row = await tx.productImage.create({
      data: {
        productId: input.productId,
        position: product.urls.length,
        mimeType: input.image.mimeType,
        size: input.data.byteLength,
        width: input.image.width,
        height: input.image.height,
        alt: input.alt,
        data: input.data,
      },
      select: { id: true },
    });
    const url = mediaUrl(row.id);
    await writeList(tx, input.productId, [...product.urls, url]);
    return { ok: true, id: row.id, url, slug: product.slug, categorySlug: product.categorySlug } as const;
  });
}

export async function moveProductImage(
  productId: string,
  url: string,
  to: 'up' | 'down' | 'first',
): Promise<ImageResult<Touched>> {
  return prisma.$transaction(async (tx) => {
    const product = await lock(tx, productId);
    const from = product?.urls.indexOf(url) ?? -1;
    if (!product || from < 0) return { ok: false, error: 'not-found' } as const;

    const urls = [...product.urls];
    const target = to === 'first' ? 0 : to === 'up' ? from - 1 : from + 1;
    if (target >= 0 && target < urls.length && target !== from) {
      urls.splice(from, 1);
      urls.splice(target, 0, url);
      await writeList(tx, productId, urls);
    }
    return { ok: true, slug: product.slug, categorySlug: product.categorySlug } as const;
  });
}

/**
 * Remove a photograph from a piece.
 *
 * Refused when it is the last one on a live piece (a live piece with no picture
 * shows a placeholder), and when a past order recorded it: order history
 * snapshots the image URL, and deleting the row would leave those orders
 * pointing at nothing. Legacy paths are only taken off the list — the file
 * under /public is not ours to delete.
 */
export async function removeProductImage(productId: string, url: string): Promise<ImageResult<Touched>> {
  return prisma.$transaction(async (tx) => {
    const product = await lock(tx, productId);
    if (!product || !product.urls.includes(url)) return { ok: false, error: 'not-found' } as const;
    if (product.status === 'ACTIVE' && product.urls.length <= 1) {
      return { ok: false, error: 'last-live' } as const;
    }
    const id = mediaIdOf(url);
    if (id && (await tx.orderItem.count({ where: { image: url } })) > 0) {
      return { ok: false, error: 'in-orders' } as const;
    }
    await writeList(tx, productId, product.urls.filter((u) => u !== url));
    if (id) await tx.productImage.deleteMany({ where: { id, productId } });
    return { ok: true, slug: product.slug, categorySlug: product.categorySlug } as const;
  });
}

/** The alt text of one stored photograph. The `productId` check is the IDOR guard. */
export async function setProductImageAlt(
  productId: string,
  imageId: string,
  alt: string,
): Promise<ImageResult<Touched>> {
  const image = await prisma.productImage.findFirst({
    where: { id: imageId, productId },
    select: { product: { select: { slug: true, category: { select: { slug: true } } } } },
  });
  if (!image) return { ok: false, error: 'not-found' };
  await prisma.productImage.updateMany({ where: { id: imageId, productId }, data: { alt } });
  return { ok: true, slug: image.product.slug, categorySlug: image.product.category.slug };
}
