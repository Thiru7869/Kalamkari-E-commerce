/**
 * React must survive an element whose children arrive late while the page is
 * being hydrated. The React inside Next 15.5 did not rewind its place in the
 * document when it retried such an element, and threw error 418 at random on the
 * shop and home pages, whenever streamed data lost a race with the scripts.
 * `scripts/webpack/react-hydration-replay-loader.cjs` backports the fix.
 *
 * This makes the race certain: the client's children are a promise, so the list
 * must suspend and be retried. It runs the React that Next ships, as built (with
 * the loader) and as published (without), in a real browser.
 */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { launch, step, ok, summary } from '../harness.mjs';

const require = createRequire(import.meta.url);
const backport = require('../../webpack/react-hydration-replay-loader.cjs');
const compiled = resolve('node_modules/next/dist/compiled');

const entry = `
  const React = require('react');
  const { hydrateRoot } = require('react-dom/client');
  const row = (text) => React.createElement('li', { key: text }, text);
  const box = document.getElementById('box');
  window.errors = [];
  const rows = Promise.resolve([row('one'), row('two')]);
  React.startTransition(() => {
    hydrateRoot(box, React.createElement('ul', null, rows), {
      onRecoverableError: (e) => window.errors.push(String(e.message)),
    });
  });
`;

async function bundle(patched) {
  const out = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: 'js' },
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: {
      react: join(compiled, 'react'),
      'react-dom': join(compiled, 'react-dom'),
      scheduler: join(compiled, 'scheduler'),
    },
    plugins: patched
      ? [{
          name: 'backport',
          setup(b) {
            b.onLoad({ filter: /react-dom-client\.production\.js$/ }, (args) => ({
              contents: backport(readFileSync(args.path, 'utf8')),
              loader: 'js',
            }));
          },
        }]
      : [],
  });
  return out.outputFiles[0].text;
}

const { browser, page } = await launch();

async function hydrate(patched) {
  await page.setContent('<!doctype html><div id="box"><ul><li>one</li><li>two</li></ul></div>');
  await page.evaluate(() => (window.first = document.querySelector('li')));
  await page.addScriptTag({ content: await bundle(patched) });
  await page.waitForTimeout(600);
  return page.evaluate(() => ({
    errors: window.errors,
    kept: window.first === document.querySelector('li'),
    items: document.querySelectorAll('li').length,
  }));
}

await step('a list whose rows arrive during hydration keeps the server page, with no error', async () => {
  const r = await hydrate(true);
  ok(r.errors.length === 0, r.errors.join(' | '));
  ok(r.kept && r.items === 2, JSON.stringify(r));
  return 'hydrated in place';
}, page);
await step('without the backport the same page fails, so the check above means something', async () => {
  const r = await hydrate(false);
  ok(r.errors.some((m) => m.includes('418')), 'published React no longer fails: remove the backport. ' + JSON.stringify(r));
  return 'error 418, server nodes discarded';
}, page);

const failed = summary();
await browser.close();
process.exit(failed ? 1 : 0);
