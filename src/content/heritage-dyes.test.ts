import { describe, expect, it } from 'vitest';
import { heritageDyes, heritageInks } from './heritage-dyes';
import { heritageModules } from './heritage-modules';
import { colourStories } from './process';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('heritage dyes', () => {
  it('are the workshop colours less the cream', () => {
    expect(heritageDyes.map((d) => d.hex)).toEqual(
      colourStories.filter((c) => c.id !== 'cream').map((c) => c.hex),
    );
  });

  it('cover every heritage page in the menu without repeating', () => {
    const pages = heritageModules.filter((m) => m.href !== '/our-story');
    expect(heritageDyes.length).toBeGreaterThanOrEqual(pages.length);
  });

  it('carry their ink at 4.5:1 or better', () => {
    for (const dye of heritageDyes) {
      expect(contrast(dye.hex, heritageInks[dye.ink]), dye.hex).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('heritage tints', () => {
  it('are light enough for the small text laid on them', () => {
    // The light theme's foreground and primary, from globals.css. Muted text is not used on a tint.
    for (const dye of heritageDyes) {
      for (const text of ['#211D18', '#93261A']) {
        expect(contrast(dye.tint, text), `${dye.tint} under ${text}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
