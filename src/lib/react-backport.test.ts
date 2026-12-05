import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config.mjs';

/** The build-time backport of a React hydration fix; the behaviour is in `hydration-replay.mjs`. */

const require = createRequire(import.meta.url);
const backport = require('../../scripts/webpack/react-hydration-replay-loader.cjs') as (source: string) => string;
const dir = 'node_modules/next/dist/compiled/react-dom/cjs';

describe('react hydration replay backport', () => {
  it.each(['react-dom-client.production.js', 'react-dom-client.development.js'])(
    'applies to the %s that Next ships, once, and still parses',
    (file) => {
      const source = readFileSync(`${dir}/${file}`, 'utf8');
      const patched = backport(source);
      expect(patched.split('(nextHydratableInstance = ').length).toBeGreaterThan(source.split('(nextHydratableInstance = ').length);
      expect(() => new Function(patched)).not.toThrow();
    },
  );

  it('fails the build rather than doing nothing when React has changed', () => {
    expect(() => backport('function replaySuspendedUnitOfWork() {}')).toThrow(/backport/);
  });

  it('is applied to exactly those files in the browser bundle', () => {
    const config = { module: { rules: [] as { test: RegExp }[] } };
    (nextConfig.webpack as unknown as (c: typeof config, o: { isServer: boolean }) => unknown)(config, { isServer: false });
    const [rule] = config.module.rules;
    expect(rule.test.test(String.raw`C:\app\node_modules\next\dist\compiled\react-dom\cjs\react-dom-client.production.js`)).toBe(true);
    expect(rule.test.test('/app/node_modules/next/dist/compiled/react-dom/cjs/react-dom-client.development.js')).toBe(true);
    expect(rule.test.test('/app/node_modules/react-dom/cjs/react-dom-client.production.js')).toBe(false);
  });
});
