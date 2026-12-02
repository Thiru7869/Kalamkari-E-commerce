import { site } from './site';
import { publishedFaqs, resolveFaq } from './faq';

/**
 * The assistant's knowledge base: which written answers it may give, and the
 * words a visitor uses to ask for each.
 *
 * The answers themselves are NOT written here. Each entry names a published
 * question in `faq.ts` by id, and the answer and link are read from there, so
 * the FAQ page, the offline answer engine (`src/lib/assistant/local.ts`) and the
 * model's reference material (`system-prompt.ts`) cannot drift apart. This file
 * used to carry its own copy of twelve answers; `CLAUDE.md` says `faq.ts` is the
 * only place those answers live, and now it is.
 *
 * Editorial rule, inherited from the rest of the content layer: only what is
 * known. A keyword list may be extended freely; an answer is changed in faq.ts.
 */

export type KnowledgeEntry = {
  /** The id of a published entry in `faq.ts`. */
  id: string;
  /** What a visitor would call this, in their words — used for local matching. */
  keywords: string[];
  /** Read from faq.ts. */
  answer: string;
  /** Read from faq.ts. */
  link?: { label: string; href: string };
};

const matching: { id: string; keywords: string[] }[] = [
  {
    id: 'what-is-kalamkari',
    keywords: [
      'what is kalamkari', 'kalamkari meaning', 'kalam', 'explain kalamkari',
      'about the craft', 'srikalahasti', 'history', 'tradition', 'origin',
    ],
  },
  {
    id: 'block-vs-pen',
    keywords: [
      'block print', 'printed', 'machilipatnam', 'difference', 'real or fake',
      'how do i know', 'authentic', 'genuine', 'handmade', 'screen print',
      // The phrasings people actually use for this, which is the question the
      // whole site exists to answer.
      'hand painted', 'painted or printed', 'printed or painted',
      'tell the difference', 'how to tell', 'fake', 'original', 'block printed',
    ],
  },
  {
    id: 'natural-dyes',
    keywords: [
      'dye', 'dyes', 'colour', 'color', 'natural', 'chemical', 'vegetable dye',
      'madder', 'indigo', 'iron', 'myrobalan', 'what colours', 'palette',
    ],
  },
  {
    id: 'the-process',
    keywords: [
      'how is it made', 'process', 'steps', 'how long', 'making', 'stages',
      'alum', 'mordant', 'wash', 'sun', 'how do you make',
    ],
  },
  {
    id: 'the-family',
    keywords: [
      'who', 'family', 'artist', 'artisan', 'who makes', 'viswanath', 'award',
      'muni reddy', 'rajeshwari', 'rajeshwaramma', 'vijaya lakshmi', 'muniratnamma', 'about you',
    ],
  },
  {
    id: 'care',
    keywords: [
      'wash', 'care', 'clean', 'maintain', 'dry clean', 'fade', 'iron',
      'store it', 'looking after', 'detergent',
      // Natural phrasings — a bare 'wash' also appears on the process entry,
      // so these are what separate "how do I wash it" from "how is it washed".
      'wash it', 'how to wash', 'washing', 'look after', 'care for',
    ],
  },
  {
    id: 'shipping',
    keywords: [
      'shipping', 'delivery', 'deliver', 'post', 'courier', 'how long to arrive',
      'international', 'abroad', 'free shipping', 'track',
      'do you ship', 'ship to', 'delivery time', 'how much is shipping',
      'how long does delivery', 'when will it arrive',
      // "How long" is also a process phrase (10 points there), so the shipping
      // phrasings that contain it are spelled out here to outscore it.
      'how long does shipping', 'shipping take', 'delivery take', 'how long to ship',
      'how long to deliver', 'long to arrive',
    ],
  },
  {
    id: 'custom',
    keywords: [
      'custom', 'commission', 'made to order', 'my own design', 'bespoke',
      'personalise', 'personalize', 'design my own', 'special order', 'paint something',
    ],
  },
  {
    id: 'visit',
    keywords: [
      'visit', 'address', 'where are you', 'shop location', 'come see',
      'directions', 'timings', 'open', 'hours', 'map',
    ],
  },
  {
    id: 'price',
    keywords: [
      'price', 'cost', 'how much', 'expensive', 'cheap', 'budget', 'discount',
      'why so costly', 'worth',
    ],
  },
  {
    id: 'one-of-one',
    keywords: [
      'same piece', 'another one', 'reorder', 'identical', 'out of stock',
      'sold out', 'restock', 'unique',
    ],
  },
  {
    id: 'what-we-avoid',
    keywords: [
      'never use', 'avoid', 'no chemicals', 'synthetic', 'azo', 'eco', 'organic',
      'sustainable', 'safe', 'toxic',
    ],
  },
];

/**
 * The entries, with answers joined from faq.ts. Throws at import if an id names
 * a question that is missing or still a draft, so a renamed FAQ cannot leave
 * the assistant answering with nothing.
 */
export const knowledge: KnowledgeEntry[] = matching.map(({ id, keywords }) => {
  const faq = publishedFaqs.find((f) => f.id === id);
  if (!faq) throw new Error(`assistant.ts: "${id}" is not a published question in faq.ts.`);
  const { answer, link } = resolveFaq(faq);
  return { id, keywords, answer, link };
});

/** Openers offered before the visitor has typed anything. */
/**
 * The pool the two visible suggestions rotate through.
 *
 * Two at a time, in two rows, swapping every couple of seconds — so the panel
 * shows a small, calm pair rather than a wall of four, and a visitor who does
 * not see their question in the first pair sees six more without scrolling or
 * pressing anything.
 *
 * Eight rather than four, because a rotation of four turns over in eight
 * seconds and starts repeating while somebody is still reading the greeting.
 * They are ordered so that consecutive pairs are unalike: the rotation steps by
 * two, so entries 0/1 show together, then 2/3, and a reader never sees two
 * questions about price or two about the process at once.
 */
export const starterPrompts = [
  'How is a Kalamkari saree actually made?',
  'How do I tell hand-painted from printed?',
  'Help me choose a piece under ₹15,000',
  'Where do the colours come from?',
  'What happens when a piece has sold?',
  'How should I wash it?',
  'How long does one saree take?',
  'Can I visit the workshop?',
] as const;

/**
 * What replaces the suggestions once somebody asks about ordering.
 *
 * The moment a visitor says "book", "order", "buy" or similar, more
 * questions are the wrong thing to offer — they have stopped browsing and
 * started asking for something, and the assistant is explicitly not allowed to
 * agree a price or a date (see `disclosure`). So the pair becomes the two
 * places a person can actually do that.
 *
 * These navigate rather than sending another message, which is the whole point:
 * the handover to a human happens on a page, not in the chat.
 */
export const bookingActions = [
  {
    label: 'See what is in the store',
    hint: 'Every piece there can be bought now',
    href: '/shop',
  },
  {
    label: 'Write to the store',
    hint: 'One of the family replies',
    href: '/contact',
  },
] as const;

/**
 * What counts as "they want to order something".
 *
 * Matched on the visitor's own words, lowercased, as whole-ish substrings.
 * Deliberately narrow: this swaps the suggestions away, so a false positive
 * costs somebody the questions they were reading. "Price" is *not* here —
 * asking what something costs is a browsing question and Lakshmi answers it.
 */
export const bookingIntent = [
  'book',
  'booking',
  'order a',
  'place an order',
  'buy',
  'purchase',
] as const;

/**
 * The assistant's name.
 *
 * Lakshmi, after the store itself — Sri Vijaya Lakshmi, which takes its name
 * from the founders' daughter. Naming the assistant after the house rather
 * than inventing a mascot is the point: a visitor should feel handed to
 * somebody at this counter, not routed to a product.
 *
 * `label` is what the launcher says. It is kept beside the name because
 * "Ask Lakshmi" reads as an invitation while a bare name reads as a signature,
 * and the launcher needs the former.
 */
export const assistantIdentity = {
  name: 'Lakshmi',
  label: 'Ask Lakshmi',
  /** Shown under the name in the chat header. */
  role: `Store assistant · ${site.location.town}`,
  /**
   * Short, and warm, and that is the whole brief for it.
   *
   * It used to list four things it could do in one thirty-word sentence, which
   * is a menu rather than a greeting — and the suggestions underneath are
   * already the menu. Two short sentences: hello, and an open question.
   */
  greeting: 'Namaskaram. Ask me anything about the cloth, the colours or the store.',
  /** Displayed once, so nobody mistakes this for a person in the workshop. */
  disclosure:
    'I am an AI assistant for this store — helpful on the craft and the catalogue, but not a member of the family. For prices agreed in conversation, delivery dates or anything binding, I will hand you to them.',
} as const;
