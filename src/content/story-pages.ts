import { narrativeMotifNames, narrativeMotifs, NARRATIVE_NOTE } from './catalogue';
import { family, familyHref, principalAward, storyMethod, workshopNotes } from './family';
import { heritageDyes } from './heritage-dyes';
import { heritageSections } from './heritage';
import { heritageModules } from './heritage-modules';
import { whatIsKalamkari } from './kalamkari';
import { colourStories, totalSteps } from './process';
import { site } from './site';
import { typeMaking } from './type-making';

/**
 * The seven pages under /story: one for each stop on the home page's heritage
 * line, and reached only from there. They are not in any menu or the sitemap,
 * and ask search engines not to index them (the owner's choice, 2026-12-02).
 *
 * Nothing is written here. Each page arranges copy that already exists in the
 * content files, so it cannot say what the public pages do not.
 */
export type StoryChapter = {
  heading: string;
  paragraphs: string[];
  /** One line set large. */
  pull?: string;
  /** A dye swatch beside the heading. */
  swatch?: string;
  link?: { label: string; href: string };
};

export type StoryPage = {
  slug: string;
  title: string;
  intro: string;
  dye: (typeof heritageDyes)[number];
  chapters: StoryChapter[];
  /** The way into the shop. */
  shop: { label: string; href: string };
  /** The public page that covers the same ground in full. */
  full: { label: string; href: string };
};

/** What a visitor can hold the store to. Each is stated elsewhere on the site. */
export const storyTrust = [
  { text: 'Drawn freehand with a bamboo pen', href: '/our-story' },
  { text: 'Natural colours, nothing synthetic', href: '/care' },
  { text: `${totalSteps} steps from plain cloth to finish`, href: '/process' },
  { text: `${site.location.town} Kalamkari is a registered Geographical Indication`, href: '/heritage/history' },
];

function section(id: string): StoryChapter {
  const found = heritageSections.find((s) => s.id === id);
  if (!found) throw new Error(`No heritage section "${id}"`);
  return { heading: found.heading, paragraphs: found.body, pull: found.pull };
}

function method(id: string): StoryChapter {
  const found = storyMethod.find((s) => s.id === id);
  if (!found) throw new Error(`No story method "${id}"`);
  return { heading: found.title, paragraphs: [found.body] };
}

function note(id: string): StoryChapter {
  const found = workshopNotes.find((s) => s.id === id);
  if (!found) throw new Error(`No workshop note "${id}"`);
  return { heading: found.title, paragraphs: [found.body] };
}

type Body = Pick<StoryPage, 'chapters' | 'shop' | 'full'>;

const bodies: Record<string, Body> = {
  history: {
    chapters: [section('what-it-is'), section('what-it-was-for'), section('why-it-matters')],
    shop: { label: 'Shop pieces made this way', href: '/shop' },
    full: { label: 'The long history', href: '/heritage/history' },
  },
  craftsmanship: {
    chapters: [
      ...whatIsKalamkari.facets
        .filter((f) => f.id === 'pen')
        .map((f) => ({ heading: f.heading, paragraphs: [f.body], pull: whatIsKalamkari.test })),
      note('drawing'),
      note('filling'),
      { ...note('time'), link: { label: 'How a saree is made', href: '/story/saree-making' } },
    ],
    shop: { label: 'Shop the hand-drawn pieces', href: '/shop' },
    full: { label: 'Art and craftsmanship in full', href: '/heritage/craftsmanship' },
  },
  'saree-making': {
    chapters: typeMaking.sarees.steps.map((step) => ({
      heading: step.title,
      paragraphs: step.detail ? [step.body, step.detail] : [step.body],
    })),
    shop: { label: 'Shop sarees', href: '/types/sarees' },
    full: { label: `All ${totalSteps} steps, one by one`, href: '/process' },
  },
  culture: {
    chapters: ['why-narrative', 'registers', 'scale', 'saree'].map(method),
    shop: { label: 'Shop paintings', href: '/types/paintings' },
    full: { label: 'Culture and traditions in full', href: '/heritage/culture' },
  },
  artisans: {
    chapters: [
      ...family.map((m) => ({
        // "Late" is said beside the name, never put in it.
        heading: m.name,
        paragraphs: [`${m.late ? `${m.role} (late)` : m.role}. ${m.short}`],
        link: { label: `Read about ${m.name}`, href: familyHref(m) },
      })),
      {
        heading: `${principalAward.name}, ${principalAward.year}`,
        paragraphs: [`Awarded to ${principalAward.recipient}. ${principalAward.what}`],
      },
      section('who-it-helps'),
    ],
    shop: { label: 'Shop the family’s work', href: '/shop' },
    full: { label: 'Artisans and their work', href: '/heritage/artisans' },
  },
  motifs: {
    chapters: [
      ...narrativeMotifs.map((slug) => ({
        heading: narrativeMotifNames[slug],
        paragraphs: [],
        link: { label: `What ${narrativeMotifNames[slug]} shows, and the pieces`, href: `/heritage/motifs/${slug}` },
      })),
      { heading: NARRATIVE_NOTE.heading, paragraphs: [NARRATIVE_NOTE.body] },
      method('registers'),
    ],
    shop: { label: NARRATIVE_NOTE.cta, href: NARRATIVE_NOTE.href },
    full: { label: 'Every design and motif', href: '/heritage/motifs' },
  },
  colours: {
    chapters: [
      ...colourStories.map((c) => ({ heading: c.name, swatch: c.hex, paragraphs: [c.source, c.body] })),
      { ...note('materials'), link: { label: 'How each cloth behaves', href: '/heritage/colours#cloths' } },
    ],
    shop: { label: 'Shop by colour', href: '/shop' },
    full: { label: 'Natural colours and materials', href: '/heritage/colours' },
  },
};

export function storyHref(slug: string) {
  return `/story/${slug}`;
}

/** In the order of the line: every heritage module but the family's own page. */
export const storyPages: StoryPage[] = heritageModules
  .filter((m) => m.href !== '/our-story')
  .map((m, i) => {
    const body = bodies[m.id];
    if (!body) throw new Error(`No story page for heritage module "${m.id}"`);
    return {
      slug: m.id,
      title: m.title,
      intro: m.intro,
      dye: heritageDyes[i % heritageDyes.length],
      ...body,
    };
  });
