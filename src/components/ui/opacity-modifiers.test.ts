import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import resolveConfig from 'tailwindcss/resolveConfig';
import config from '../../../tailwind.config';

/**
 * A colour's opacity modifier (`bg-kasim-950/94`) must be a step on the
 * opacity scale. Tailwind generates nothing for any other number and reports no
 * error: the photograph viewer once had no backdrop at all because of it.
 * Write an in-between value as `/[0.94]`.
 */
const steps = new Set(Object.keys(resolveConfig(config).theme.opacity ?? {}));

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return files(path);
    return /\.(tsx?|css)$/.test(e.name) && !e.name.includes('.test.') ? [path] : [];
  });

const MODIFIED =
  /(?<![\w/-])(?:bg|text|border|ring|from|via|to|fill|stroke|shadow|outline|divide|decoration|accent|caret)-[a-z]+(?:-[a-z]+)*(?:-\d{2,3})?\/(\d{1,3})(?![\w/.\]])/g;

describe('colour opacity modifiers', () => {
  it('are all steps Tailwind generates', () => {
    const unknown = files(join(process.cwd(), 'src')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(MODIFIED)]
        .filter((m) => !steps.has(m[1]!))
        .map((m) => `${file}: ${m[0]}`),
    );
    expect(unknown).toEqual([]);
  });
});
