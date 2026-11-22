/**
 * The writes behind the seed entry points. Data lives in `seed-data.ts`.
 *
 * Two rules shape this file:
 *
 *  - **Reference data is created, never overwritten.** Each row is looked up by
 *    slug and created only if missing, so running it twice changes nothing, and
 *    running it against a live database cannot clobber a motif story or a
 *    category description somebody has since edited. It only ever fills in
 *    what is missing.
 *  - **Sample products are never part of that.** They exist to demonstrate the
 *    storefront. A production database gets the reference data only, and the
 *    real catalogue is added through the admin.
 */

import type { PrismaClient } from '@prisma/client';
import { fromList } from '../src/lib/serialize';
import {
  IMG,
  DYE_BY_LABEL,
  blogPosts,
  categories,
  dyes,
  fabrics,
  motifs,
  products,
} from './seed-data';

export type SeedLog = (line: string) => void;

/** Counts of rows written, so a second run visibly reports zero created. */
export type ReferenceResult = {
  categories: number;
  fabrics: number;
  motifs: number;
  dyes: number;
  journal: number;
};

async function createMissing<T extends { slug: string }>(
  rows: readonly T[],
  exists: (slug: string) => Promise<boolean>,
  create: (row: T) => Promise<unknown>,
): Promise<number> {
  let created = 0;
  for (const row of rows) {
    if (await exists(row.slug)) continue;
    await create(row);
    created += 1;
  }
  return created;
}

/**
 * Categories, fabrics, motifs, dyes and journal entries. Idempotent.
 *
 * A find-then-create rather than `upsert`: with nothing to update, an upsert
 * still issues an UPDATE, which bumps `updatedAt` on every row and makes a
 * no-op run look like a change.
 */
export async function seedReference(
  prisma: PrismaClient,
  log: SeedLog = () => {},
): Promise<ReferenceResult> {
  const result: ReferenceResult = {
    categories: await createMissing(
      categories,
      async (slug) => (await prisma.category.count({ where: { slug } })) > 0,
      (data) => prisma.category.create({ data }),
    ),
    fabrics: await createMissing(
      fabrics,
      async (slug) => (await prisma.fabric.count({ where: { slug } })) > 0,
      (data) => prisma.fabric.create({ data }),
    ),
    motifs: await createMissing(
      motifs,
      async (slug) => (await prisma.motif.count({ where: { slug } })) > 0,
      (data) => prisma.motif.create({ data }),
    ),
    dyes: await createMissing(
      dyes,
      async (slug) => (await prisma.dye.count({ where: { slug } })) > 0,
      (data) => prisma.dye.create({ data }),
    ),
    journal: await createMissing(
      blogPosts,
      async (slug) => (await prisma.blogPost.count({ where: { slug } })) > 0,
      (post) =>
        prisma.blogPost.create({
          data: {
            slug: post.slug,
            title: post.title,
            excerpt: post.excerpt,
            body: post.body,
            coverImage: post.coverImage,
            author: post.author,
            tags: fromList(post.tags),
            readMinutes: post.readMinutes,
            published: true,
          },
        }),
    ),
  };

  log(
    `  created: ${result.categories} categories, ${result.fabrics} fabrics, ` +
      `${result.motifs} motifs, ${result.dyes} dyes, ${result.journal} journal entries ` +
      `(existing rows are left exactly as they are)`,
  );
  return result;
}

/**
 * Makes sure `email` is an ADMIN. Creates the account if it is missing and
 * promotes it if it exists. There is no password; sign-in is by email link.
 */
export async function ensureAdmin(prisma: PrismaClient, email: string, log: SeedLog = () => {}) {
  await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN' },
    create: { email, name: 'Store Admin', role: 'ADMIN' },
  });
  log(`  admin user: ${email}`);
}

/**
 * The demonstration catalogue. Requires the reference data and throws if it is
 * missing, or if a piece names a dye that is not one of the eight pots. Pieces
 * that already exist (by slug) are skipped, so it can be re-run.
 */
export async function seedSampleProducts(
  prisma: PrismaClient,
  log: SeedLog = () => {},
): Promise<number> {
  const categoryIds = new Map(
    (await prisma.category.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]),
  );
  const fabricIds = new Map(
    (await prisma.fabric.findMany({ select: { id: true, slug: true } })).map((f) => [f.slug, f.id]),
  );
  const motifIds = new Map(
    (await prisma.motif.findMany({ select: { id: true, slug: true } })).map((m) => [m.slug, m.id]),
  );
  const dyeIds = new Map(
    (await prisma.dye.findMany({ select: { id: true, slug: true } })).map((d) => [d.slug, d.id]),
  );

  if (categoryIds.size === 0 || dyeIds.size === 0) {
    throw new Error(
      'Reference data is missing. Run `npm run db:seed:reference` before the sample catalogue.',
    );
  }

  let created = 0;
  for (const p of products) {
    const categoryId = categoryIds.get(p.category);
    if (!categoryId) throw new Error(`Unknown category "${p.category}" on product ${p.slug}`);

    /*
      The filterable index over `naturalDyes`, built from the same array.

      Deduplicated because the join table's primary key is the pair, and a
      piece that legitimately names one pot twice ("Madder red" for the border
      and again for the pallu) would otherwise abort the whole seed on a
      unique-constraint violation rather than on anything the data got wrong.
    */
    const dyeLinks = [
      ...new Set(
        p.dyes.map((label) => {
          const slug = DYE_BY_LABEL[label];
          if (!slug) {
            throw new Error(
              `Unknown dye "${label}" on product ${p.slug}. ` +
                `Add it to DYE_BY_LABEL (and to \`dyes\` if it is a new pot), ` +
                `or the piece will not appear under its own colour filter.`,
            );
          }
          return dyeIds.get(slug)!;
        }),
      ),
    ];

    if ((await prisma.product.count({ where: { slug: p.slug } })) > 0) continue;

    await prisma.product.create({
      data: {
        slug: p.slug,
        name: p.name,
        summary: p.summary,
        description: p.description,
        categoryId,
        fabricId: p.fabric ? fabricIds.get(p.fabric) : undefined,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        // Four placeholder views per piece: full, detail, reverse, in-use.
        images: fromList([
          `${IMG}/${p.slug}-1.jpg`,
          `${IMG}/${p.slug}-2.jpg`,
          `${IMG}/${p.slug}-3.jpg`,
          `${IMG}/${p.slug}-4.jpg`,
        ]),
        naturalDyes: fromList(p.dyes),
        dimensions: p.dimensions,
        careNotes: fromList(p.care ?? []),
        craftDays: p.craftDays,
        artisan: p.artisan,
        stock: p.stock ?? 1,
        featured: p.featured ?? false,
        masterpiece: p.masterpiece ?? false,
        motifs: {
          create: p.motifs
            .map((slug) => motifIds.get(slug))
            .filter((id): id is string => Boolean(id))
            .map((motifId) => ({ motifId })),
        },
        dyes: { create: dyeLinks.map((dyeId) => ({ dyeId })) },
      },
    });
    created += 1;
  }
  log(`  ${created} sample products created (${products.length - created} already present)`);
  return created;
}
