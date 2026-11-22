import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The admin guard rules from CLAUDE.md, enforced by reading the source.
 *
 * These are static on purpose. The failure they prevent leaves no trace at
 * runtime: a page that runs a query before checking who is asking still renders
 * correctly for an administrator, still redirects an anonymous visitor, and
 * leaks its data only inside the response that carries the redirect. No test
 * that *uses* the page would see it, so the order of statements is asserted.
 */

const root = join(process.cwd(), 'src');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
const rel = (file: string) => file.slice(root.length + 1).split('\\').join('/');
const read = (file: string) => readFileSync(file, 'utf8');

const adminFiles = walk(join(root, 'app', 'admin'));
const pages = adminFiles.filter((f) => /[\\/]page\.tsx$/.test(f));
const routes = adminFiles.filter((f) => /[\\/]route\.ts$/.test(f));

/** The body of the default export of a page, from its opening brace. */
function defaultExportBody(source: string): string {
  const start = source.search(/export default (?:async )?function/);
  expect(start, 'page has a default export').toBeGreaterThanOrEqual(0);
  const open = source.indexOf('{', source.indexOf(')', start));
  return source.slice(open + 1);
}

describe('admin pages', () => {
  it('finds the pages (so this test cannot pass by scanning nothing)', () => {
    expect(pages.length).toBeGreaterThanOrEqual(10);
  });

  it.each(pages.map((f) => [rel(f), f]))('%s awaits requireAdmin() before anything else', (_name, file) => {
    const body = defaultExportBody(read(file));
    // The first statement, ignoring comments, is the guard.
    const first = body
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .trim();
    expect(first).toMatch(/^(?:const \w+ = )?await requireAdmin\(\)/);
  });
});

describe('admin route handlers', () => {
  it('finds the handlers', () => {
    expect(routes.length).toBeGreaterThanOrEqual(3);
  });

  it.each(routes.map((f) => [rel(f), f]))('%s checks the caller before it reads anything', (_name, file) => {
    const source = read(file);
    const guard = source.search(/requireAdmin\(\)|checkAdminWrite\(/);
    // What a handler does after the guard: a query, a helper that queries, or reading the upload.
    const firstQuery = source.search(/prisma\.|\$queryRaw|add\w+\(|readBodyWithLimit\(/);
    expect(guard, 'has a guard').toBeGreaterThanOrEqual(0);
    expect(firstQuery, 'reads something').toBeGreaterThanOrEqual(0);
    expect(guard).toBeLessThan(firstQuery);
  });
});

describe('admin server actions', () => {
  const actionFiles = walk(join(root, 'app', 'actions')).filter(
    (f) => /admin[^\\/]*\.ts$/.test(f) && !/test/.test(f),
  );

  it('finds the action files', () => {
    expect(actionFiles.length).toBeGreaterThanOrEqual(3);
  });

  it.each(actionFiles.map((f) => [rel(f), f]))('%s: every exported action checks the admin first', (_name, file) => {
    const parts = read(file).split(/\nexport async function /).slice(1);
    expect(parts.length).toBeGreaterThan(0);
    for (const part of parts) {
      const name = part.split('(')[0];
      // `guard()` is the local wrapper in admin.ts around checkAdminWrite.
      const guard = part.search(/checkAdminWrite\(|guard\(/);
      const firstQuery = part.search(/prisma\.|transitionOrder\(|\$transaction/);
      expect(guard, `${name} has a guard`).toBeGreaterThanOrEqual(0);
      if (firstQuery >= 0) expect(guard, `${name} guards before it reads or writes`).toBeLessThan(firstQuery);
    }
  });

  it('keeps the admin wrapper honest: it is checkAdminWrite and nothing weaker', () => {
    const source = read(join(root, 'app', 'actions', 'admin.ts'));
    expect(source).toMatch(/async function guard\([\s\S]{0,300}checkAdminWrite\(/);
  });
});

describe('role assignment', () => {
  it('no application code assigns the ADMIN role: it comes only from the seed, by SEED_ADMIN_EMAIL', () => {
    const offenders: string[] = [];
    for (const file of walk(root)) {
      if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file) || rel(file).startsWith('test/')) continue;
      // Writing the role: `role: 'ADMIN'` in data, as opposed to comparing it.
      if (/role\s*:\s*['"]ADMIN['"]/.test(read(file))) offenders.push(rel(file));
    }
    expect(offenders).toEqual([]);
  });

  it('the seed scripts that create an administrator read the address from the environment', () => {
    for (const script of ['seed-reference.ts', 'seed.ts']) {
      expect(readFileSync(join(process.cwd(), 'prisma', script), 'utf8')).toContain('SEED_ADMIN_EMAIL');
    }
  });
});
