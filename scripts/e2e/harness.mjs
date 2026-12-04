/**
 * Shared helpers for the end-to-end specs. Not a test framework: a spec is a
 * plain script that calls `step()` and exits non-zero if any step failed.
 *
 * Safety: the harness refuses to run unless the database it is pointed at is the
 * throwaway one `run.mjs` created (name `kalamkari_e2e`, loopback host). The specs
 * delete carts and create and delete users, so they must never see another database.
 */
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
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
export async function step(name, fn, page) {
  try {
    const detail = await fn();
    results.push({ name, ok: true });
    console.log('  PASS', name, detail ? '— ' + detail : '');
  } catch (e) {
    const message = String(e.message).split('\n')[0].slice(0, 240);
    results.push({ name, ok: false });
    console.log('  FAIL', name, '—', message);
    if (page) await page.screenshot({ path: join(OUT, name.replace(/\W+/g, '_').slice(0, 60) + '.png') }).catch(() => {});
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
  return { browser, ctx, page, consoleErrors };
}

export function summary() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
  return failed.length;
}
