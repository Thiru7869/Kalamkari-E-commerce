/**
 * A full backup-and-restore drill on throwaway databases. Touches nothing real.
 *
 *   node scripts/ops/backup-drill.mjs        (npm run ops:backup-drill)
 *
 * 1. Starts its own PostgreSQL (embedded-postgres) in a temporary folder.
 * 2. Creates `svl_drill_source`, applies every migration, loads the development
 *    seed, and adds rows the seed lacks: a commission with picture bytes.
 * 3. Proves the verifier can fail: a copy with one changed row must not match.
 * 4. Dumps the source with pg_dump (scripts/ops/db-backup.mjs), restores into
 *    an empty `svl_drill_restore` (db-restore-verify.mjs), and compares every
 *    table's row count and content.
 *
 * Needs the PostgreSQL 18+ client tools (PATH or PG_BIN). Without them, steps
 * 1–3 still run and the script exits 3 saying the drill did NOT run: it never
 * reports a backup as verified when no backup was taken.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup } from './db-backup.mjs';
import { restoreAndVerify } from './db-restore-verify.mjs';
import { compareSnapshots, snapshot } from './db-verify.mjs';
import { pgToolsAvailable } from './pg-tools.mjs';

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const { default: EmbeddedPostgres } = await import('embedded-postgres');
const port = await freePort();
const dir = mkdtempSync(join(tmpdir(), 'svl-drill-'));
const pg = new EmbeddedPostgres({
  databaseDir: join(dir, 'data'),
  user: 'svl',
  password: 'svl-drill-only',
  port,
  persistent: false,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
  onError: () => {},
});
const url = (db) => `postgresql://svl:svl-drill-only@127.0.0.1:${port}/${db}?schema=public`;
const SOURCE = url('svl_drill_source');
const RESTORE = url('svl_drill_restore');
const MUTANT = url('svl_drill_mutant');

const step = (text) => console.log(`\n» ${text}`);
let exitCode = 0;

try {
  step('Starting a throwaway PostgreSQL');
  await pg.initialise();
  await pg.start();
  for (const db of ['svl_drill_source', 'svl_drill_restore', 'svl_drill_mutant']) await pg.createDatabase(db);

  step('Migrating and seeding the source');
  const env = { ...process.env, DATABASE_URL: SOURCE, DIRECT_DATABASE_URL: SOURCE, SEED_ADMIN_EMAIL: 'admin@example.com' };
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env, stdio: 'pipe', shell: true });
  execFileSync('npx', ['tsx', 'prisma/seed.ts'], { env, stdio: 'pipe', shell: true });

  const { PrismaClient } = await import('@prisma/client');
  const source = new PrismaClient({ datasources: { db: { url: SOURCE } } });
  await source.commissionRequest.create({
    data: {
      name: 'Drill Customer',
      email: 'drill@example.test',
      pieceType: 'saree',
      brief: 'Backup drill row with binary attachment and Telugu text: శ్రీకాళహస్తి',
      attachments: {
        create: { filename: 'drill.jpg', mimeType: 'image/jpeg', size: 4, data: new Uint8Array([0xff, 0xd8, 0xff, 0x00]) },
      },
    },
  });
  await source.$disconnect();
  const sourceSnapshot = await snapshot(SOURCE);
  const total = Object.values(sourceSnapshot).reduce((sum, t) => sum + t.rows, 0);
  console.log(`  ${Object.keys(sourceSnapshot).length} tables, ${total} rows`);

  step('Checking the verifier can tell two databases apart');
  const mutantEnv = { ...env, DATABASE_URL: MUTANT, DIRECT_DATABASE_URL: MUTANT };
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: mutantEnv, stdio: 'pipe', shell: true });
  const emptyProblems = compareSnapshots(sourceSnapshot, await snapshot(MUTANT));
  if (emptyProblems.length === 0) throw new Error('Verifier failed to notice an empty copy.');
  const fake = structuredClone(sourceSnapshot);
  const someTable = Object.keys(fake).find((t) => fake[t].rows > 0);
  fake[someTable].fingerprint = 'different';
  if (compareSnapshots(sourceSnapshot, fake).length !== 1) throw new Error('Verifier failed to notice changed content.');
  if (compareSnapshots(sourceSnapshot, structuredClone(sourceSnapshot)).length !== 0) {
    throw new Error('Verifier reported a difference between identical snapshots.');
  }
  console.log('  ok: an empty copy and a changed row are both reported; identical snapshots match');

  if (!pgToolsAvailable()) {
    console.log(
      '\nDRILL NOT RUN: pg_dump / pg_restore (PostgreSQL 18+) were not found on PATH or in PG_BIN.\n' +
        'No backup was taken and nothing has been verified. Install the client tools and run again.',
    );
    exitCode = 3;
  } else {
    step('Dumping the source with pg_dump');
    const file = join(dir, 'drill.dump');
    const dumped = backup(SOURCE, file);
    console.log(`  pg_dump ${dumped.major}: ${dumped.bytes} bytes in ${dumped.seconds.toFixed(1)}s`);

    step('Restoring into an empty database and comparing every table');
    const restored = await restoreAndVerify({ dump: file, target: RESTORE, source: SOURCE });
    console.log(`  restored in ${restored.seconds.toFixed(1)}s`);
    if (restored.problems.length) {
      console.error(`\nDRILL FAILED:\n  ${restored.problems.join('\n  ')}`);
      exitCode = 1;
    } else {
      console.log(
        `\nDRILL PASSED: all ${Object.keys(restored.tables).length} tables (${total} rows) match in row count and content.`,
      );
    }
  }
} catch (error) {
  console.error(`\nDRILL ERROR: ${error instanceof Error ? error.message : error}`);
  exitCode = 1;
} finally {
  await pg.stop().catch(() => {});
  rmSync(dir, { recursive: true, force: true });
}
process.exit(exitCode);
