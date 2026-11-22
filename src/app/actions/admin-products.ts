'use server';

import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { log } from '@/lib/log';
import { adminFailure, checkAdminWrite } from '@/lib/admin-guard';
import { revalidateCatalogue } from '@/lib/revalidate-catalogue';
import { fromList, toList } from '@/lib/serialize';
import type { FormState } from '@/lib/form-state';
import {
  fieldErrorsOf,
  productFormSchema,
  readProductForm,
  resolveDyeLines,
  type ProductFormInput,
} from '@/lib/product-admin';
import { PRODUCT_IMAGE_LIMITS } from '@/lib/product-images';
import {
  moveProductImage,
  removeProductImage,
  setProductImageAlt,
  type ImageFailure,
} from '@/lib/product-images-db';

/*
  Product admin actions.

  Every one starts with checkAdminWrite(): a server action is a public POST
  endpoint, so the layout guard does not cover it. Only async functions and
  types are exported — see lib/form-state.ts for why.
*/

export type ImageActionResult = { ok: true; message: string } | { ok: false; error: string };

const IMAGE_ERRORS: Record<ImageFailure, string> = {
  'not-found': 'That photograph is not on this piece any more. Reload the page.',
  limit: `A piece can have at most ${PRODUCT_IMAGE_LIMITS.maxPerProduct} photographs.`,
  'last-live': 'A live piece needs at least one photograph. Make it a draft first, or add another before removing this one.',
  'in-orders': 'This photograph appears on past orders, so it is kept. Add the new one, move it first, and leave this one.',
};

/** Rows the form needs to be checked against, in one round trip. */
async function referenceData(input: ProductFormInput) {
  const [category, fabric, motifs, dyes] = await Promise.all([
    prisma.category.findUnique({ where: { id: input.categoryId }, select: { id: true, slug: true } }),
    input.fabricId
      ? prisma.fabric.findUnique({ where: { id: input.fabricId }, select: { id: true } })
      : Promise.resolve(null),
    prisma.motif.findMany({ where: { id: { in: input.motifIds } }, select: { id: true } }),
    prisma.dye.findMany({ select: { id: true, slug: true, name: true } }),
  ]);
  return { category, fabric, motifs, dyes };
}

/** Everything that can be wrong with the references, as field errors. */
function referenceErrors(
  input: ProductFormInput,
  ref: Awaited<ReturnType<typeof referenceData>>,
): { errors: Record<string, string>; dyeIds: string[] } {
  const errors: Record<string, string> = {};
  if (!ref.category) errors.categoryId = 'Choose a category from the list';
  if (input.fabricId && !ref.fabric) errors.fabricId = 'Choose a cloth from the list';
  if (ref.motifs.length !== new Set(input.motifIds).size) errors.motifIds = 'One of the chosen motifs no longer exists';

  const resolved = resolveDyeLines(input.naturalDyes, ref.dyes);
  if (!resolved.ok) {
    errors.naturalDyes = `“${resolved.line}” does not begin with one of the dyes. Start each line with a dye name: ${ref.dyes
      .map((d) => d.name)
      .join(', ')}.`;
  }
  return { errors, dyeIds: resolved.ok ? resolved.dyeIds : [] };
}

const invalid = (errors: Record<string, string>): FormState => ({
  status: 'error',
  message: 'Please check the highlighted fields.',
  errors,
});

export async function createProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const check = await checkAdminWrite('createProduct');
  if (!check.ok) return { status: 'error', message: adminFailure(check) };

  const parsed = productFormSchema.safeParse(readProductForm(formData));
  if (!parsed.success) return invalid(fieldErrorsOf(parsed.error));
  const input = parsed.data;

  // A new piece has no photographs yet — they are added on the next screen —
  // and a live piece with none would show a placeholder to every buyer.
  if (input.status === 'ACTIVE') {
    return invalid({ status: 'Save it as a draft first, add photographs, then make it live' });
  }

  const ref = await referenceData(input);
  const { errors, dyeIds } = referenceErrors(input, ref);
  if (Object.keys(errors).length) return invalid(errors);

  let created: { id: string };
  try {
    created = await prisma.product.create({
      data: {
        slug: input.slug,
        name: input.name,
        summary: input.summary,
        description: input.description,
        categoryId: input.categoryId,
        fabricId: input.fabricId || null,
        price: input.price,
        compareAtPrice: input.compareAtPrice ?? null,
        images: '',
        naturalDyes: fromList(input.naturalDyes),
        dimensions: input.dimensions || null,
        careNotes: input.careNotes || null,
        craftDays: input.craftDays ?? null,
        artisan: input.artisan || null,
        stock: input.stock,
        status: input.status,
        featured: input.featured,
        masterpiece: input.masterpiece,
        motifs: { create: [...new Set(input.motifIds)].map((motifId) => ({ motifId })) },
        dyes: { create: dyeIds.map((dyeId) => ({ dyeId })) },
      },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return invalid({ slug: 'Another piece already uses this address. Choose a different one.' });
    }
    throw error;
  }

  log.info('admin.product_created', { admin: check.admin.id, product: created.id });
  revalidateCatalogue({ slug: input.slug, categorySlug: ref.category?.slug });
  redirect(`/admin/products/${created.id}/edit?created=1`);
}

class StockChanged extends Error {}

export async function updateProduct(
  productId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const check = await checkAdminWrite('updateProduct');
  if (!check.ok) return { status: 'error', message: adminFailure(check) };

  const existing = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, slug: true, images: true, category: { select: { slug: true } } },
  });
  if (!existing) return { status: 'error', message: 'That piece no longer exists.' };

  // The address of a published piece is part of every link to it, so it is set
  // once. Whatever the form says, the stored slug stands.
  const raw = { ...readProductForm(formData), slug: existing.slug };
  const parsed = productFormSchema.safeParse(raw);
  if (!parsed.success) return invalid(fieldErrorsOf(parsed.error));
  const input = parsed.data;

  if (input.status === 'ACTIVE' && toList(existing.images).length === 0) {
    return invalid({ status: 'Add at least one photograph before making it live' });
  }

  const ref = await referenceData(input);
  const { errors, dyeIds } = referenceErrors(input, ref);
  if (Object.keys(errors).length) return invalid(errors);

  /*
    Stock. A piece can sell while this form is open, so writing the number on
    screen back would put a sold one-of-one on sale again. The form carries the
    stock it was opened with: if the field was not touched, the column is not
    written at all; if it was, it is written only if nobody changed it since.
  */
  const expectedRaw = formData.get('expectedStock');
  const expectedStock = typeof expectedRaw === 'string' && /^\d{1,4}$/.test(expectedRaw) ? Number(expectedRaw) : null;
  if (expectedStock === null) return { status: 'error', message: 'The form is out of date. Reload the page.' };
  const stockEdited = input.stock !== expectedStock;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          name: input.name,
          summary: input.summary,
          description: input.description,
          categoryId: input.categoryId,
          fabricId: input.fabricId || null,
          price: input.price,
          compareAtPrice: input.compareAtPrice ?? null,
          naturalDyes: fromList(input.naturalDyes),
          dimensions: input.dimensions || null,
          careNotes: input.careNotes || null,
          craftDays: input.craftDays ?? null,
          artisan: input.artisan || null,
          status: input.status,
          featured: input.featured,
          masterpiece: input.masterpiece,
        },
      });
      await tx.productMotif.deleteMany({ where: { productId } });
      await tx.productMotif.createMany({
        data: [...new Set(input.motifIds)].map((motifId) => ({ productId, motifId })),
      });
      await tx.productDye.deleteMany({ where: { productId } });
      await tx.productDye.createMany({ data: dyeIds.map((dyeId) => ({ productId, dyeId })) });

      if (stockEdited) {
        const changed = await tx.product.updateMany({
          where: { id: productId, stock: expectedStock },
          data: { stock: input.stock },
        });
        if (changed.count === 0) throw new StockChanged();
      }
    });
  } catch (error) {
    if (error instanceof StockChanged) {
      return {
        status: 'error',
        message:
          'The stock changed while you were editing — most likely a sale. Nothing was saved. Reload the page and check the number.',
      };
    }
    throw error;
  }

  log.info('admin.product_updated', { admin: check.admin.id, product: productId });
  revalidateCatalogue({ slug: existing.slug, categorySlug: ref.category?.slug });
  // The old category's page lists it too, if the piece moved.
  if (existing.category.slug !== ref.category?.slug) {
    revalidateCatalogue({ slug: existing.slug, categorySlug: existing.category.slug });
  }
  return { status: 'success', message: 'Saved.' };
}

/* -------------------------------------------------------------------------- */
/* Photographs. Uploading is a route handler (admin/products/[id]/images) so a  */
/* file is not pushed through the server-action body limit.                    */
/* -------------------------------------------------------------------------- */

export async function moveProductImageAction(
  productId: string,
  url: string,
  to: 'up' | 'down' | 'first',
): Promise<ImageActionResult> {
  const check = await checkAdminWrite('moveProductImage');
  if (!check.ok) return { ok: false, error: adminFailure(check) };
  if (!['up', 'down', 'first'].includes(to)) return { ok: false, error: 'Unknown move.' };

  const result = await moveProductImage(productId, url, to);
  if (!result.ok) return { ok: false, error: IMAGE_ERRORS[result.error] };

  log.info('admin.product_image_moved', { admin: check.admin.id, product: productId, to });
  revalidateCatalogue(result);
  return { ok: true, message: 'Order saved.' };
}

export async function removeProductImageAction(productId: string, url: string): Promise<ImageActionResult> {
  const check = await checkAdminWrite('removeProductImage');
  if (!check.ok) return { ok: false, error: adminFailure(check) };

  const result = await removeProductImage(productId, url);
  if (!result.ok) return { ok: false, error: IMAGE_ERRORS[result.error] };

  log.info('admin.product_image_removed', { admin: check.admin.id, product: productId });
  revalidateCatalogue(result);
  return { ok: true, message: 'Photograph removed.' };
}

export async function saveProductImageAlt(
  productId: string,
  imageId: string,
  alt: string,
): Promise<ImageActionResult> {
  const check = await checkAdminWrite('saveProductImageAlt');
  if (!check.ok) return { ok: false, error: adminFailure(check) };

  const text = String(alt ?? '').replace(/\s+/g, ' ').trim();
  if (text.length > PRODUCT_IMAGE_LIMITS.maxAltLength) {
    return { ok: false, error: `Use at most ${PRODUCT_IMAGE_LIMITS.maxAltLength} characters.` };
  }

  const result = await setProductImageAlt(productId, imageId, text);
  if (!result.ok) return { ok: false, error: IMAGE_ERRORS[result.error] };

  log.info('admin.product_image_alt', { admin: check.admin.id, product: productId });
  revalidateCatalogue(result);
  return { ok: true, message: 'Description saved.' };
}
