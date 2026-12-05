/**
 * Shared helpers for the end-to-end specs. Not a test framework: a spec is a
 * plain script that calls `step()` and exits non-zero if any step failed.
 *
 * Safety: the harness refuses to run unless the database it is pointed at is the
 * throwaway one `run.mjs` created (name `kalamkari_e2e`, loopback host). The specs
 * delete carts and create and delete users, so they must never see another database.
 */
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EOL } from 'node:os';
import { PrismaClient } from '@prisma/client';

export const BASE = (process.env.E2E_BASE_URL ?? '').replace(/\/$/, '');
if (!BASE) throw new Error('E2E_BASE_URL is not set: run these through `npm run test:e2e`');
export const OUT = process.env.E2E_OUT ?? join(process.cwd(), '.e2e-output');
mkdirSync(OUT, { recursive: true });
export const sessions = JSON.parse(readFileSync(process.env.E2E_SESSIONS, 'utf8'));

const dbUrl = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid');
if (!['127.0.0.1', 'localhost'].includes(dbUrl.hostname) || !dbUrl.pathname.startsWith('/kalamkari_e2e')) {
  throw new Error('REFUSING: DATABASE_URL is not the throwaway end-to-end database');
}
export const prisma = new PrismaClient();

export const results = [];
/** Every context opened by this spec, so a failure can be written up. */
const opened = [];
const fileName = (text) => text.replace(/\W+/g, '_').slice(0, 60);

/**
 * What a failed step leaves behind: for each open page its address, what the
 * browser logged, the failed and non-GET requests, the document as it stood and
 * a screenshot; on CI also a Playwright trace of the context so far.
 */
async function diagnose(name) {
  for (const [i, c] of opened.entries()) {
    if (c.page.isClosed()) continue;
    const base = join(OUT, `fail-${fileName(name)}-${i}`);
    const html = await c.page.content().catch(() => '');
    const lines = [`step: ${name}`, `url: ${c.page.url()}`, ...c.journal.slice(-80)];
    writeFileSync(base + '.log', lines.map((line) => line + EOL).join(''));
    if (html) writeFileSync(base + '.html', html);
    await c.page.screenshot({ path: base + '.png' }).catch(() => {});
    if (c.tracing) {
      await c.ctx.tracing.stopChunk({ path: base + '.zip' }).catch(() => {});
      await c.ctx.tracing.startChunk().catch(() => {});
    }
  }
}

export async function step(name, fn, page) {
  try {
    const detail = await fn();
    results.push({ name, ok: true });
    console.log('  PASS', name, detail ? '— ' + detail : '');
  } catch (e) {
    const message = String(e.message).split('\n')[0].slice(0, 240);
    results.push({ name, ok: false });
    console.log('  FAIL', name, '—', message);
    if (page) await page.screenshot({ path: join(OUT, fileName(name) + '.png') }).catch(() => {});
    await diagnose(name);
  }
}
export function ok(condition, message) { if (!condition) throw new Error(message); }

/**
 * A browser context. Content-Security-Policy messages the browser prints are
 * appended to E2E_CSP_FILE, so a run doubles as a violation survey.
 */
export async function launch({ width = 1280, height = 900, theme = 'light', token, touch = false } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(() => { try { localStorage.setItem('svl_announce', '0'); localStorage.setItem('svl_intro_off', '1'); } catch {} });
  if (token) await ctx.addCookies([{ name: 'authjs.session-token', value: token, url: BASE }]);
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    const text = m.text();
    if (/content security policy|\[report only\]/i.test(text) && process.env.E2E_CSP_FILE) {
      appendFileSync(process.env.E2E_CSP_FILE, `${page.url().replace(BASE, '')}\t${text.slice(0, 300)}\n`);
    }
    if (m.type() === 'error') consoleErrors.push(text.slice(0, 160));
  });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + String(e.message).slice(0, 160)));
  const journal = [];
  const note = (line) => journal.push(`${new Date().toISOString()} ${line.slice(0, 600)}`);
  page.on('console', (m) => note(`console.${m.type()} ${m.text()}`));
  page.on('pageerror', (e) => note(`pageerror at ${page.url()} ${e.stack ?? e.message}`));
  page.on('requestfailed', (r) => note(`request failed ${r.method()} ${r.url()} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => {
    const method = r.request().method();
    if (method !== 'GET' || r.status() >= 400) note(`${method} ${r.status()} ${r.url()}`);
  });
  page.on('framenavigated', (f) => f === page.mainFrame() && note(`navigated ${f.url()}`));
  const tracing = Boolean(process.env.CI || process.env.E2E_TRACE);
  if (tracing) {
    await ctx.tracing.start({ screenshots: true, snapshots: true });
    await ctx.tracing.startChunk();
  }
  opened.push({ ctx, page, journal, tracing });
  return { browser, ctx, page, consoleErrors };
}

export function summary() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
  return failed.length;
}
