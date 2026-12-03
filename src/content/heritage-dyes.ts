/**
 * The dyes the heritage pages are marked with, taken in turn: the home page's
 * heritage line, the cloths in the Heritage menu and the pages under /story.
 * Decoration only: a dye says nothing about the page it marks.
 *
 * `hex` is `colourStories` (process.ts) less the cream, which would not show on
 * the cotton ground, copied so the header does not ship the whole process copy
 * to every page. `heritage-dyes.test.ts` fails if the two drift. `ink` is the
 * text laid over the dye; `tint` is the same dye thinned until it can be a page
 * ground: clearly coloured, and still light enough for dark text (light theme;
 * the dark theme mixes `hex` into its own ground).
 */
export const heritageDyes: { hex: string; ink: 'light' | 'dark'; tint: string }[] = [
  { hex: '#22201D', ink: 'light', tint: '#D8D2C6' },
  { hex: '#8E2F22', ink: 'light', tint: '#EFC5B9' },
  { hex: '#C66857', ink: 'dark', tint: '#F6D0C9' },
  { hex: '#D4A337', ink: 'dark', tint: '#F2D88C' },
  { hex: '#2C4268', ink: 'light', tint: '#C0CEE9' },
  { hex: '#4A5D3A', ink: 'light', tint: '#CEDAB2' },
  { hex: '#6F4B31', ink: 'light', tint: '#E3C8AA' },
];

/** The two inks. The dark one is near black: pink needs it to pass 4.5:1. */
export const heritageInks = { light: '#FBF8F2', dark: '#14110F' } as const;
