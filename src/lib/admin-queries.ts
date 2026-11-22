import type { Prisma } from '@prisma/client';

/**
 * The `where` clauses of the admin lists, separate from the pages so they can be
 * tested against a real database.
 *
 * Every `contains` states `mode: 'insensitive'`: Postgres' LIKE is
 * case-sensitive, and without it a search for "svl-4k" finds nothing while the
 * page renders a perfectly good "no orders". No build step can catch that.
 */

export function orderListWhere(filter: { status?: string; q?: string }): Prisma.OrderWhereInput {
  return {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.q
      ? {
          OR: [
            { number: { contains: filter.q, mode: 'insensitive' } },
            { email: { contains: filter.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

export function customerListWhere(q: string): Prisma.UserWhereInput {
  return q
    ? {
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};
}
