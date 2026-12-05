/**
 * npm run test:e2e
 *
 * End-to-end tests in a real browser against a real production server and a
 * throwaway PostgreSQL. Prerequisite: `npm run build` (the build is the thing
 * under test). Nothing here touches the DATABASE_URL from your .env.
 *
 * Per spec: fresh sessions and a fresh `next start`, which also resets the
 * in-memory rate limiter so one spec cannot starve the next.
 *
 *   npm run test:e2e              every spec
 *   npm run test:e2e -- shop admin   only those
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync, mkdirSync, readFileSync, openSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const ROOT = process.cwd();
const SPECS = ['shop', 'customer', 'lifecycle', 'admin', 'forms', 'keyboard', 'quick-view', 'enhancements', 'discovery', 'hydration-replay'];
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
if (!existsSync(join(ROOT, '.next', 'BUILD_ID'))) {
  console.error('No production build: run `npm run build` first.');
  process.exit(2);
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const a = s.address();
      s.close(() => resolve(a.port));
    });
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { default: EmbeddedPostgres } = await import('embedded-postgres');
const pgPort = await freePort();
const dataDir = mkdtempSync(join(tmpdir(), 'svl-e2e-pg-'));
const out = join(ROOT, '.e2e-output');
mkdirSync(out, { recursive: true });
const cspFile = join(out, 'csp-messages.tsv');
writeFileSync(cspFile, '');
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'svl',
  password: 'svl-e2e-only',
  port: pgPort,
  persistent: false,
  // Windows initialises WIN1252 by default, which cannot store Indic text.
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
  onError: () => {},
});
const url = `postgresql://svl:svl-e2e-only@127.0.0.1:${pgPort}/kalamkari_e2e?schema=public`;

let server = null;
let failed = 0;
async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  await new Promise((resolve) => {
    s.once('exit', resolve);
    s.kill();
    setTimeout(resolve, 5000);
  });
}
async function cleanup() {
  await stopServer();
  await pg.stop().catch(() => {});
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
process.on('SIGINT', async () => {
  await cleanup();
  process.exit(130);
});

try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('kalamkari_e2e');
  const dbEnv = { ...process.env, DATABASE_URL: url, DIRECT_DATABASE_URL: url, SEED_ADMIN_EMAIL: 'admin@example.com' };
  console.log('Preparing the throwaway database (migrate + development seed)...');
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: dbEnv, stdio: 'pipe', shell: true });
  execFileSync('npx', ['tsx', 'prisma/seed.ts'], { env: dbEnv, stdio: 'pipe', shell: true });

  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient({ datasources: { db: { url } } });
  const makeSessions = async () => {
    const mk = async (email, name, role) => {
      const user = await db.user.upsert({ where: { email }, update: {}, create: { email, name, role, emailVerified: new Date() } });
      const token = randomBytes(24).toString('hex');
      await db.session.create({ data: { sessionToken: token, userId: user.id, expires: new Date(Date.now() + 86_400_000) } });
      return { id: user.id, email, token };
    };
    const file = join(out, 'sessions.json');
    writeFileSync(
      file,
      JSON.stringify({
        customer: await mk('buyer@example.com', 'Test Buyer', 'CUSTOMER'),
        deleter: await mk('leaver@example.com', 'Test Leaver', 'CUSTOMER'),
        admin: await mk('admin@example.com', 'Admin', 'ADMIN'),
      }),
    );
    return file;
  };

  for (const name of SPECS.filter((s) => !only.length || only.includes(s))) {
    const appPort = await freePort();
    const base = `http://localhost:${appPort}`;
    const env = {
      ...dbEnv,
      AUTH_SECRET: process.env.AUTH_SECRET || 'e2e-' + randomBytes(24).toString('hex'),
      NEXT_PUBLIC_SITE_URL: base,
      VERCEL_ENV: '',
    };
    server = spawn(process.execPath, [join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', String(appPort)], {
      env,
      stdio: ['ignore', openSync(join(out, `server-${name}.log`), 'w'), openSync(join(out, `server-${name}.log`), 'a')],
    });
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      try {
        up = (await fetch(base + '/api/health')).ok;
      } catch {
        /* not listening yet */
      }
      if (!up) await sleep(1000);
    }
    if (!up) throw new Error('the production server did not start');
    const sessionsFile = await makeSessions();
    console.log(`\n=== ${name} ===`);
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, [join(ROOT, 'scripts/e2e/specs', name + '.mjs')], {
        env: { ...env, E2E_BASE_URL: base, E2E_SESSIONS: sessionsFile, E2E_OUT: out, E2E_CSP_FILE: cspFile },
        stdio: 'inherit',
      });
      child.on('exit', (c) => resolve(c ?? 1));
    });
    if (code !== 0) failed++;
    await stopServer();
  }
  await db.$disconnect();

  const csp = readFileSync(cspFile, 'utf8').trim().split('\n').filter(Boolean);
  console.log(`\nContent-Security-Policy messages seen by the browser: ${csp.length} (.e2e-output/csp-messages.tsv)`);
} catch (e) {
  console.error(e);
  failed++;
} finally {
  await cleanup();
}
console.log(failed ? `\n${failed} spec(s) failed` : '\nAll end-to-end specs passed');
process.exit(failed ? 1 : 0);
