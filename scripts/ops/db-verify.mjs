/**
 * Proving two databases hold the same data: row count and a content
 * fingerprint for every table in the public schema (Prisma's migration table
 * included). A restore that "finished without errors" is not proof; this is.
 *
 *   node scripts/ops/db-verify.mjs --source <url> --target <url>
 *
 * The fingerprint is md5 over every row's text form, sorted, so it does not
 * depend on physical order. Bytes columns (commission pictures, product
 * photographs) are included. Prints table names and counts, never row data.
 */
import { PrismaClient } from '@prisma/client';
import { arg, describeUrl, isMain } from './pg-tools.mjs';

export async function snapshot(url) {
  const db = new PrismaClient({ datasources: { db: { url } } });
  try {
    const tables = await db.$queryRawUnsafe(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
    );
    const out = {};
    for (const { table_name: name } of tables) {
      const quoted = `"${String(name).replace(/"/g, '""')}"`;
      const [row] = await db.$queryRawUnsafe(
        `SELECT count(*)::int AS n, coalesce(md5(string_agg(t::text, '|' ORDER BY t::text)), '') AS fp FROM ${quoted} t`,
      );
      out[name] = { rows: row.n, fingerprint: row.fp };
    }
    return out;
  } finally {
    await db.$disconnect();
  }
}

/** Every table whose count or content differs, or that exists on one side only. */
export function compareSnapshots(source, target) {
  const problems = [];
  for (const name of new Set([...Object.keys(source), ...Object.keys(target)])) {
    const a = source[name];
    const b = target[name];
    if (!a) problems.push(`${name}: only in target`);
    else if (!b) problems.push(`${name}: missing from target`);
    else if (a.rows !== b.rows) problems.push(`${name}: ${a.rows} rows in source, ${b.rows} in target`);
    else if (a.fingerprint !== b.fingerprint) problems.push(`${name}: same row count, different content`);
  }
  return problems;
}

export async function verify(sourceUrl, targetUrl) {
  const source = await snapshot(sourceUrl);
  const target = await snapshot(targetUrl);
  return { source, problems: compareSnapshots(source, target) };
}

if (isMain(import.meta.url, 'db-verify.mjs')) {
  const source = arg('source');
  const target = arg('target');
  if (!source || !target) {
    console.error('Usage: node scripts/ops/db-verify.mjs --source <url> --target <url>');
    process.exit(2);
  }
  const { source: counts, problems } = await verify(source, target);
  console.log(`Compared ${describeUrl(source)} with ${describeUrl(target)}:`);
  for (const [name, { rows }] of Object.entries(counts)) console.log(`  ${name.padEnd(28)} ${rows}`);
  if (problems.length) {
    console.error(`\nMISMATCH:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`\nAll ${Object.keys(counts).length} tables match in row count and content.`);
}
