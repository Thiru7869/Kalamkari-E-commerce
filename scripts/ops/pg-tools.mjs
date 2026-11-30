/**
 * Finding the PostgreSQL client tools, and helpers shared by the ops scripts.
 *
 * `pg_dump` must be at least the server's major version. Local development runs
 * PostgreSQL 18 (embedded-postgres); Neon's version is whatever the project was
 * created with. Set PG_BIN to the folder holding pg_dump/pg_restore if they are
 * not on PATH (e.g. the "bin" folder of the EDB Windows binaries zip).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function pgTool(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  if (process.env.PG_BIN) {
    const full = join(process.env.PG_BIN, exe);
    if (!existsSync(full)) throw new Error(`${exe} not found in PG_BIN.`);
    return full;
  }
  try {
    execFileSync(exe, ['--version'], { stdio: 'pipe' });
    return exe;
  } catch {
    throw new Error(
      `${name} is not installed or not on PATH. Install the PostgreSQL client tools (version 18 or newer), ` +
        'or set PG_BIN to their folder. See docs/runbook-backup-restore.md.',
    );
  }
}

/** True when the client tools can be found, without throwing. */
export function pgToolsAvailable() {
  try {
    pgTool('pg_dump');
    pgTool('pg_restore');
    return true;
  } catch {
    return false;
  }
}

export function toolMajor(tool) {
  const text = execFileSync(tool, ['--version'], { encoding: 'utf8' });
  const match = /(\d+)(?:\.\d+)?/.exec(text);
  return match ? Number(match[1]) : NaN;
}

/** Host and database of a URL, for messages. Never the user or password. */
export function describeUrl(url) {
  const u = new URL(url);
  return `${u.hostname}/${u.pathname.replace(/^\//, '')}`;
}

/** Neon's pooled hosts contain "-pooler"; pg_dump needs the direct endpoint. */
export function isPooled(url) {
  return /-pooler\./.test(new URL(url).hostname);
}

/** Strip Prisma-only query parameters libpq does not understand. */
export function libpqUrl(url) {
  const u = new URL(url);
  for (const key of ['schema', 'pgbouncer', 'connection_limit', 'pool_timeout']) u.searchParams.delete(key);
  return u.toString();
}

export function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

/** True when this module file is the script node was asked to run. */
export function isMain(metaUrl, file) {
  return (process.argv[1] ?? '').replace(/\\/g, '/').endsWith(file) && metaUrl.endsWith(file);
}
