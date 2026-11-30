import { colourDyeSlug, colourStories } from '@/content/process';
import type { PotStory } from './dye-pots';

/** A dye row as the catalogue queries return it: its slug and how many pieces carry it. */
type DyeWithCount = { slug: string; _count: { products: number } };

/**
 * The pots for `DyePots`: each dye the catalogue has, joined to its colour
 * account in `colourStories` through `colourDyeSlug` (the one place colour ids
 * and dye slugs meet). A dye with no account is left out rather than shown
 * without one.
 */
export function toPotStories(dyes: DyeWithCount[]): PotStory[] {
  return dyes.flatMap((dye) => {
    const story = colourStories.find((s) => colourDyeSlug[s.id] === dye.slug);
    if (!story) return [];
    return [
      {
        slug: dye.slug,
        name: story.name,
        localName: story.localName,
        hex: story.hex,
        ink: story.ink,
        source: story.source,
        method: story.method,
        body: story.body,
        note: story.note,
        usedFor: story.usedFor,
        routes: story.routes,
        count: dye._count.products,
      },
    ];
  });
}
