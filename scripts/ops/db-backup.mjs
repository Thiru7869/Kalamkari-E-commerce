/**
 * Take a logical backup (pg_dump, custom format) of a database.
 *
 *   node scripts/ops/db-backup.mjs --url <DIRECT database url> --out backups/svl-2026-11-29.dump
 *
 * Read-only on the source. Use the DIRECT (unpooled) URL; a pooled one is
 * refused. The file holds customer personal data: store it encrypted, away
 * from the database's own account, and delete old copies (runbook section 2).
 * The URL is never printed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { arg, describeUrl, isMain, isPooled, libpqUrl, pgTool, toolMajor } from './pg-tools.mjs';

export function backup(url, out) {
  if (isPooled(url)) throw new Error('Refusing a pooled URL (host contains "-pooler"). Use DIRECT_DATABASE_URL.');
  if (existsSync(out)) throw new Error('Refusing to overwrite an existing file.');
  const pgDump = pgTool('pg_dump');
  mkdirSync(dirname(out), { recursive: true });
  const started = Date.now();
  execFileSync(pgDump, ['--format=custom', '--no-owner', '--no-privileges', `--file=${out}`, libpqUrl(url)], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  return { bytes: statSync(out).size, seconds: (Date.now() - started) / 1000, major: toolMajor(pgDump) };
}

if (isMain(import.meta.url, 'db-backup.mjs')) {
  const url = arg('url');
  const out = arg('out');
  if (!url || !out) {
    console.error('Usage: node scripts/ops/db-backup.mjs --url <direct-url> --out <file.dump>');
    process.exit(2);
  }
  try {
    const result = backup(url, out);
    console.log(
      `pg_dump ${result.major}: ${describeUrl(url)} → ${out} (${result.bytes} bytes, ${result.seconds.toFixed(1)}s)`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Backup failed.');
    process.exit(1);
  }
}
