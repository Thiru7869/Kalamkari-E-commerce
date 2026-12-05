import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeProduct, makeUser, stockOf } from '@/test/fixtures';
import { setProductStock } from '@/app/actions/admin';
import { ADMIN_DENIED_MESSAGE } from '@/lib/admin-guard';

/**
 * The quick stock edit against a real Postgres. A save carries the figure the
 * row was showing; the database refuses it if that figure is no longer true.
 */

async function as(role: 'ADMIN' | 'CUSTOMER') {
  const user = await makeUser(role);
  testState.session = { user: { id: user.id, role } };
}

/** What checkout does to a piece: a conditional decrement. */
const sell = (id: string) =>
  prisma.product.updateMany({ where: { id, stock: { gte: 1 } }, data: { stock: { decrement: 1 } } });

describe('the quick stock edit', () => {
  it('will not put a sold piece back on sale from a row opened before the sale', async () => {
    await as('ADMIN');
    const piece = await makeProduct({ stock: 1 });
    await sell(piece.id);

    const result = await setProductStock(piece.id, 2, 1);

    expect(result).toMatchObject({ ok: false, currentStock: 0 });
    expect(result.ok ? '' : result.error).toMatch(/now 0\. Nothing was saved/);
    expect(await stockOf(piece.id)).toBe(0);
  });

  it('applies a change when the figure is still true', async () => {
    await as('ADMIN');
    const piece = await makeProduct({ stock: 1 });
    expect(await setProductStock(piece.id, 2, 1)).toMatchObject({ ok: true });
    expect(await stockOf(piece.id)).toBe(2);
  });

  it('accepts exactly one of two saves made from the same figure', async () => {
    await as('ADMIN');
    const piece = await makeProduct({ stock: 1 });

    const results = await Promise.all([setProductStock(piece.id, 5, 1), setProductStock(piece.id, 7, 1)]);

    const won = results.findIndex((r) => r.ok);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await stockOf(piece.id)).toBe([5, 7][won]);
  });

  it('never loses a sale that races the save', async () => {
    await as('ADMIN');
    for (let round = 0; round < 10; round += 1) {
      const piece = await makeProduct({ stock: 1 });
      const [saved, sold] = await Promise.all([setProductStock(piece.id, 5, 1), sell(piece.id)]);

      expect(sold.count).toBe(1);
      // Save first: 5, then one sold. Sale first: the save is refused and nothing is left.
      expect(await stockOf(piece.id)).toBe(saved.ok ? 4 : 0);
    }
  });

  it('answers a missing piece without throwing', async () => {
    await as('ADMIN');
    expect(await setProductStock('does-not-exist', 2, 1)).toEqual({ ok: false, error: 'That piece no longer exists.' });
  });

  it('refuses anybody who is not an administrator and changes nothing', async () => {
    const piece = await makeProduct({ stock: 1 });
    testState.session = null;
    expect(await setProductStock(piece.id, 2, 1)).toEqual({ ok: false, error: ADMIN_DENIED_MESSAGE });
    await as('CUSTOMER');
    expect(await setProductStock(piece.id, 2, 1)).toEqual({ ok: false, error: ADMIN_DENIED_MESSAGE });
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('refuses a figure that is negative, fractional, too large or not a number, and changes nothing', async () => {
    await as('ADMIN');
    const piece = await makeProduct({ stock: 1 });
    for (const bad of [-1, 1.5, 1000, Number.NaN]) {
      expect(await setProductStock(piece.id, bad, 1), `stock ${bad}`).toMatchObject({ ok: false });
    }
    for (const bad of [-1, 1.5, 2 ** 31, Number.NaN, undefined as unknown as number]) {
      expect(await setProductStock(piece.id, 2, bad), `expected ${bad}`).toMatchObject({ ok: false });
    }
    expect(await stockOf(piece.id)).toBe(1);
  });
});
