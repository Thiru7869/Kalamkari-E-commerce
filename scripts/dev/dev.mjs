/**
 * `npm run dev` — one command from a fresh clone to a running site.
 *
 * 1. Makes a `.env` from `.env.example` if there is none.
 * 2. If that `.env` has no real database URL, starts a local PostgreSQL
 *    (embedded-postgres, data kept in `.local-db/`), applies the migrations and,
 *    on the very first run, seeds the catalogue.
 * 3. Starts `next dev`, and stops the database when you press Ctrl+C.
 *
 * A `.env` that already points at a real database (Neon, your own Postgres) is
 * respected: nothing is started, created or changed, and this just runs Next.
 * It is real PostgreSQL either way — see CLAUDE.md on why not SQLite.
 */

import { execSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const envPath = resolve(root, '.env');
const dataDir = resolve(root, '.local-db');
const PREFERRED_PORT = 54320;
const DB = 'kalamkari_dev';
const urlFor = (port) => `postgresql://svl:svl-local-dev@127.0.0.1:${port}/${DB}?schema=public`;
const localUrl = urlFor(PREFERRED_PORT);

/** Whether something is already listening on the port. */
const isTaken = (port) =>
  new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(true));
    probe.once('listening', () => probe.close(() => done(false)));
    probe.listen(port, '127.0.0.1');
  });

/**
 * Whether a live PostgreSQL answers on the port. A port can be "taken" by a
 * dead server's orphaned child processes, which accept the connection and
 * never reply; so this sends Postgres's own SSLRequest handshake and waits for
 * its one-byte answer instead of trusting that something is listening.
 */
const answers = (port) =>
  new Promise((done) => {
    const socket = connect({ port, host: '127.0.0.1' });
    const finish = (ok) => {
      socket.destroy();
      done(ok);
    };
    socket.setTimeout(2000, () => finish(false));
    socket.once('error', () => finish(false));
    socket.once('connect', () => socket.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])));
    socket.once('data', (d) => finish(d[0] === 0x4e || d[0] === 0x53)); // 'N' or 'S'
  });

/** The preferred port if it is free, otherwise the next free one above it. */
async function freePortFrom(start) {
  for (let port = start; port < start + 50; port++) if (!(await isTaken(port))) return port;
  throw new Error(`No free port between ${start} and ${start + 49}`);
}

const log = (m) => console.log(`\x1b[36m[dev]\x1b[0m ${m}`);

/** The value of KEY in a dotenv text, or ''. */
function read(text, key) {
  const m = new RegExp(`^${key}=(.*)$`, 'm').exec(text);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

function set(text, key, value) {
  const line = `${key}="${value}"`;
  return new RegExp(`^${key}=.*$`, 'm').test(text)
    ? text.replace(new RegExp(`^${key}=.*$`, 'm'), line)
    : `${text.trimEnd()}\n${line}\n`;
}

const isReal = (url) => Boolean(url) && !/USER:PASSWORD|HOST[-.]/.test(url);

/* ------------------------------ 1. .env file ------------------------------ */

if (!existsSync(envPath)) {
  writeFileSync(envPath, readFileSync(resolve(root, '.env.example'), 'utf8'));
  log('Created .env from .env.example');
}

let env = readFileSync(envPath, 'utf8');
let changed = false;

if (read(env, 'AUTH_SECRET').length < 32) {
  env = set(env, 'AUTH_SECRET', randomBytes(32).toString('base64'));
  changed = true;
  log('Generated an AUTH_SECRET');
}

const useLocalDb = !isReal(read(env, 'DATABASE_URL'));
if (useLocalDb) {
  env = set(env, 'DATABASE_URL', localUrl);
  env = set(env, 'DIRECT_DATABASE_URL', localUrl);
  changed = true;
}
if (changed) writeFileSync(envPath, env);

// Tell the child processes the same thing the file now says.
const childEnv = { ...process.env };
for (const key of ['DATABASE_URL', 'DIRECT_DATABASE_URL', 'AUTH_SECRET']) {
  childEnv[key] = read(env, key);
}

/* ---------------------------- 2. local database --------------------------- */

let pg = null;

if (useLocalDb || read(env, 'DATABASE_URL') === localUrl) {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const fresh = !existsSync(resolve(dataDir, 'PG_VERSION'));

  // This project's database is a single Postgres owning .local-db/, so a second
  // one cannot start beside it. If one is already up on the usual port (an
  // earlier `npm run dev`, or one left behind), use it rather than fail.
  const running = existsSync(resolve(dataDir, 'postmaster.pid')) && (await answers(PREFERRED_PORT));
  if (!running && (await isTaken(PREFERRED_PORT)) && existsSync(resolve(dataDir, 'postmaster.pid'))) {
    console.error(
      `\n[dev] Port ${PREFERRED_PORT} is held by a database that does not answer, and it owns .local-db/.\n` +
        `      It is left over from an earlier run that was killed. End the leftover postgres.exe\n` +
        `      processes (Task Manager, or: Get-Process postgres | Stop-Process -Force) and run this again.\n`,
    );
    process.exit(1);
  }
  if (running) {
    log(`A local database is already running on port ${PREFERRED_PORT}; using it.`);
  }

  // Otherwise, like Next, do not give up when the port is taken: use the next
  // free one for this run. .env is left alone and the child processes are told
  // the real URL.
  const PORT = running ? PREFERRED_PORT : await freePortFrom(PREFERRED_PORT);
  if (!running && PORT !== PREFERRED_PORT) {
    log(`Port ${PREFERRED_PORT} is in use; the database will use ${PORT} for this run.`);
    childEnv.DATABASE_URL = urlFor(PORT);
    childEnv.DIRECT_DATABASE_URL = urlFor(PORT);
  }

  if (!running) {
    pg = new EmbeddedPostgres({
      databaseDir: dataDir,
      user: 'svl',
      password: 'svl-local-dev',
      port: PORT,
      persistent: true,
      // Windows initialises WIN1252, which cannot store the Telugu in the catalogue.
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      onLog: () => undefined,
      onError: () => undefined,
    });

    try {
      if (fresh) {
        log('Setting up a local PostgreSQL in .local-db/ (first run only)…');
        await pg.initialise();
      }
      await pg.start();
      if (fresh) await pg.createDatabase(DB);
      log(`PostgreSQL running on port ${PORT}`);
    } catch (error) {
      console.error(
        `\n[dev] Could not start the local database on port ${PORT}.\n` +
          `      Another copy of "npm run dev" may already be running, or the port is taken.\n` +
          `      ${error?.message ?? error}\n`,
      );
      process.exit(1);
    }
  }
}

const run = (command) => execSync(command, { cwd: root, env: childEnv, stdio: 'inherit' });

try {
  log('Applying database migrations…');
  run('npx prisma generate');
  run('npx prisma migrate deploy');

  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient({ datasources: { db: { url: childEnv.DATABASE_URL } } });
  const products = await prisma.product.count().catch(() => 0);
  await prisma.$disconnect();
  if (products === 0) {
    log('Seeding the catalogue (first run only)…');
    run('npm run db:seed');
  }
} catch (error) {
  console.error(`\n[dev] Database setup failed: ${error?.message ?? error}\n`);
  if (pg) await pg.stop().catch(() => undefined);
  process.exit(1);
}

/* ------------------------------- 3. Next dev ------------------------------ */

// No port is pinned: Next starts on 3000 and moves up to the next free port
// if it is taken. An explicit -p / --port on the command line still wins.
const extra = process.argv.slice(2);
const next = spawn('npx', ['next', 'dev', '--turbopack', ...extra], {
  cwd: root,
  env: childEnv,
  stdio: 'inherit',
  shell: true,
});

let stopping = false;
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  if (process.platform === 'win32') {
    try {
      execSync(`taskkill /pid ${next.pid} /T /F`, { stdio: 'ignore' });
    } catch {
      // already gone
    }
  } else {
    next.kill('SIGTERM');
  }
  if (pg) await pg.stop().catch(() => undefined);
  process.exit(code);
}

next.on('exit', (code) => void shutdown(code ?? 0));
process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));
