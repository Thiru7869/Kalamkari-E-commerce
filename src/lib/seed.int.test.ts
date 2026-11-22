import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { ensureAdmin, seedReference, seedSampleProducts } from '../../prisma/seed-lib';
import { blogPosts, categories, dyes, fabrics, motifs, products } from '../../prisma/seed-data';

/**
 * The production seed is reference data only, and safe to run twice. Run
 * against the throwaway integration database.
 */

const counts = async () => ({
  categories: await prisma.category.count(),
  fabrics: await prisma.fabric.count(),
  motifs: await prisma.motif.count(),
  dyes: await prisma.dye.count(),
  journal: await prisma.blogPost.count(),
  products: await prisma.product.count(),
});

describe('seedReference', () => {
  it('creates the reference data and no products, and is idempotent', async () => {
    const productsBefore = await prisma.product.count();

    const first = await seedReference(prisma);
    const after = await counts();
    expect(after.categories).toBeGreaterThanOrEqual(categories.length);
    expect(after.fabrics).toBeGreaterThanOrEqual(fabrics.length);
    expect(after.motifs).toBeGreaterThanOrEqual(motifs.length);
    expect(after.dyes).toBeGreaterThanOrEqual(dyes.length);
    expect(after.journal).toBeGreaterThanOrEqual(blogPosts.length);
    expect(after.products).toBe(productsBefore); // the reference seed never writes a product
    expect(first.dyes + first.categories + first.motifs + first.fabrics + first.journal).toBeGreaterThanOrEqual(0);

    const second = await seedReference(prisma);
    expect(second).toEqual({ categories: 0, fabrics: 0, motifs: 0, dyes: 0, journal: 0 });
    expect(await counts()).toEqual(after);
  });

  it('never overwrites a row that already exists', async () => {
    await seedReference(prisma);
    await prisma.motif.update({ where: { slug: 'ramayana' }, data: { story: 'Edited by the store.' } });
    await seedReference(prisma);
    expect((await prisma.motif.findUniqueOrThrow({ where: { slug: 'ramayana' } })).story).toBe('Edited by the store.');
  });
});

describe('ensureAdmin', () => {
  it('creates an admin, promotes an existing customer, and is repeatable', async () => {
    await ensureAdmin(prisma, 'owner@store.test');
    await ensureAdmin(prisma, 'owner@store.test');
    expect(await prisma.user.count({ where: { email: 'owner@store.test' } })).toBe(1);

    await prisma.user.create({ data: { email: 'later@store.test', role: 'CUSTOMER' } });
    await ensureAdmin(prisma, 'later@store.test');
    expect((await prisma.user.findUniqueOrThrow({ where: { email: 'later@store.test' } })).role).toBe('ADMIN');
  });
});

describe('seedSampleProducts', () => {
  it('writes the sample catalogue on top of reference data, with colour filters, and can be re-run', async () => {
    await seedReference(prisma);
    const before = await prisma.product.count();
    await seedSampleProducts(prisma);
    const afterFirst = await prisma.product.count();
    expect(afterFirst).toBeGreaterThanOrEqual(before + 1);
    expect(afterFirst - before).toBeLessThanOrEqual(products.length);

    const linked = await prisma.productDye.count();
    expect(linked).toBeGreaterThan(0);

    expect(await seedSampleProducts(prisma)).toBe(0);
    expect(await prisma.product.count()).toBe(afterFirst);
  });
});
