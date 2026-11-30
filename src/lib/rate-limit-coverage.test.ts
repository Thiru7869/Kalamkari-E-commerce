import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIMITS } from '@/lib/rate-limit-core';

/**
 * Every server action and route handler is either rate-limited or on a short,
 * explained list of exceptions.
 *
 * A new action that writes or sends mail is exactly the thing that gets shipped
 * without a limiter, because nothing fails when it is missing. So the list of
 * what is allowed to be unlimited is written down here, with the reason, and a
 * new unlimited endpoint has to be added to it on purpose.
 */

const root = join(process.cwd(), 'src');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
const rel = (file: string) => file.slice(root.length + 1).split('\\').join('/');

const LIMITER = /limitBy\w+\(|checkRateLimit\(|checkAdminWrite\(|assertSignInAllowed\(|guard\(|requireAdmin\(/;

/** `file::function` entries that are deliberately not limited, and why. */
const UNLIMITED: Record<string, string> = {
  'app/api/health/route.ts::GET':
    'Uptime probe: one SELECT 1, no data returned. Limiting it would make the monitor the thing that gets blocked.',
  'app/api/health/route.ts::HEAD': 'Same probe.',
  'app/api/razorpay/webhook/route.ts::POST':
    'Authenticated by signature over the raw body, and at-least-once: throttling it would drop real payment events.',
  'app/api/cron/expire-orders/route.ts::GET':
    'Scheduled job: refuses every call without the CRON_SECRET bearer token, compared in constant time, and is idempotent.',
  'app/media/product/[id]/route.ts::GET':
    'Public, immutable, ETag-cached photographs; a repeat request is answered 304 without reading the blob.',
};

const targets = walk(join(root, 'app')).filter(
  (f) => /[\\/]actions[\\/][^\\/]+\.ts$|[\\/]route\.ts$/.test(f) && !/\.test\./.test(f),
);

describe('rate-limit coverage', () => {
  it('scans the real files', () => {
    expect(targets.length).toBeGreaterThanOrEqual(20);
  });

  const cases = targets.flatMap((file) => {
    const parts = readFileSync(file, 'utf8').split(/\nexport (?:async )?function /).slice(1);
    return parts.map((body) => ({ id: `${rel(file)}::${body.split('(')[0]}`, body }));
  });

  it.each(cases.map((c) => [c.id, c.body]))('%s is limited or explained', (id, body) => {
    if (UNLIMITED[id]) return;
    expect(body, `${id} has no rate limit or admin guard`).toMatch(LIMITER);
  });

  it('has no stale exceptions', () => {
    const ids = new Set(cases.map((c) => c.id));
    for (const key of Object.keys(UNLIMITED)) expect(ids.has(key), `${key} no longer exists`).toBe(true);
  });

  it('every limiter name used in code is defined', () => {
    const used = new Set<string>();
    for (const file of walk(root).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))) {
      for (const m of readFileSync(file, 'utf8').matchAll(/limitBy(?:Ip|Key|PrivateKey)\(\s*'(\w+)'/g)) used.add(m[1]);
    }
    for (const name of used) expect(Object.keys(LIMITS), `unknown limiter ${name}`).toContain(name);
  });
});
