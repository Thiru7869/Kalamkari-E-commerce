/**
 * Restore a dump into a SCRATCH database and prove it matches its source.
 *
 *   node scripts/ops/db-restore-verify.mjs --dump <file> --target <scratch-url> \
 *        [--source <url the dump was taken from>] --confirm-scratch
 *
 * The target must be an EMPTY database that is not production: a Neon branch
 * made for the purpose, or a local one. `--confirm-scratch` is required, the
 * target may not equal the source, and a target that already has tables is
 * refused, so this cannot be pointed at a live database by a slip.
 *
 * With --source, every table's row count and content fingerprint is compared
 * (db-verify.mjs). Compare against a source that has not changed since the
 * dump (a Neon branch made at the same moment), or expect live tables to differ.
 */
import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { arg, describeUrl, isMain, libpqUrl, pgTool } from './pg-tools.mjs';
import { verify } from './db-verify.mjs';

export async function restoreAndVerify({ dump, target, source }) {
  if (source && libpqUrl(source) === libpqUrl(target)) throw new Error('Refusing: target is the same database as source.');

  const db = new PrismaClient({ datasources: { db: { url: target } } });
  const [{ n }] = await db.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`,
  );
  await db.$disconnect();
  if (n > 0) {
    throw new Error(`Refusing: ${describeUrl(target)} already has ${n} tables. Restore only into an empty scratch database.`);
  }

  const started = Date.now();
  execFileSync(
    pgTool('pg_restore'),
    ['--no-owner', '--no-privileges', '--exit-on-error', `--dbname=${libpqUrl(target)}`, dump],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
  const seconds = (Date.now() - started) / 1000;
  if (!source) return { seconds, tables: null, problems: [] };
  const { source: counts, problems } = await verify(source, target);
  return { seconds, tables: counts, problems };
}

if (isMain(import.meta.url, 'db-restore-verify.mjs')) {
  const dump = arg('dump');
  const target = arg('target');
  const source = arg('source');
  if (!dump || !target || !process.argv.includes('--confirm-scratch')) {
    console.error(
      'Usage: node scripts/ops/db-restore-verify.mjs --dump <file> --target <scratch-url> [--source <url>] --confirm-scratch',
    );
    process.exit(2);
  }
  try {
    const result = await restoreAndVerify({ dump, target, source });
    console.log(`Restored into ${describeUrl(target)} in ${result.seconds.toFixed(1)}s.`);
    if (result.problems.length) {
      console.error(`MISMATCH:\n  ${result.problems.join('\n  ')}`);
      process.exit(1);
    }
    if (result.tables) console.log(`Verified: all ${Object.keys(result.tables).length} tables match in row count and content.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Restore failed.');
    process.exit(1);
  }
}
