import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
  A plain function, not vi.fn(): Vitest tracks every rejection a spy returns and
  fails the test for an error the code under test has caught, which is exactly
  the case being tested here.
*/
const db = vi.hoisted(() => ({ failure: null as Error | null }));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: async () => {
      if (db.failure) throw db.failure;
      return [{ '?column?': 1 }];
    },
  },
}));

import { GET, HEAD } from '@/app/api/health/route';

beforeEach(() => {
  db.failure = null;
});

describe('GET /api/health', () => {
  it('answers 200 with only { ok: true } when the database responds', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('answers 503 with no detail when the database is down', async () => {
    db.failure = new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2');
    const response = await GET();
    expect(response.status).toBe(503);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ ok: false });
    expect(text).not.toContain('10.0.0.5');
    expect(text).not.toContain('hunter2');
  });

  it('is never cacheable', async () => {
    expect((await GET()).headers.get('cache-control')).toBe('no-store');
  });

  it('answers HEAD with the same status and no body', async () => {
    const up = await HEAD();
    expect(up.status).toBe(200);
    expect(await up.text()).toBe('');

    db.failure = new Error('down');
    const down = await HEAD();
    expect(down.status).toBe(503);
    expect(await down.text()).toBe('');
  });
});
