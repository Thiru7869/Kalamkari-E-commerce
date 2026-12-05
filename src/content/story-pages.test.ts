import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heritageModules } from './heritage-modules';
import { mainNav } from './nav';
import { storyPages } from './story-pages';

describe('story pages', () => {
  it('give every stop on the heritage line a page with something to read', () => {
    expect(storyPages.map((p) => p.slug)).toEqual(
      heritageModules.filter((m) => m.href !== '/our-story').map((m) => m.id),
    );
    for (const page of storyPages) expect(page.chapters.length, page.slug).toBeGreaterThan(1);
  });

  it('stay hidden: in no menu and not in the sitemap', () => {
    expect(JSON.stringify(mainNav)).not.toContain('/story/');
    expect(readFileSync('src/app/sitemap.ts', 'utf8')).not.toContain('/story/');
  });

  it('say "late" of M Muni Reddy and nobody else', () => {
    const lines = storyPages.find((p) => p.slug === 'artisans')!.chapters;
    const late = lines.filter((c) => c.paragraphs[0]?.includes('(late)')).map((c) => c.heading);
    expect(late).toEqual(['M Muni Reddy']);
  });
});
