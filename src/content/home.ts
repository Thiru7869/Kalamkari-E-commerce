import { site } from './site';
import { totalSteps } from './process';

/**
 * The home page's own copy and slides.
 *
 * Everything here points at a page that already says it; nothing is a new
 * claim. Prices, availability and counts are never written here — they are
 * read from the catalogue when the page renders.
 */

/** One frame of the hero carousel: a piece on the shelf, or a category. */
export type HeroSlide = {
  id: string;
  title: string;
  /** One short line under the title: price and availability, or a blurb. */
  detail: string;
  href: string;
  /** The link text, e.g. "View the piece" or "See sarees". */
  cta: string;
  image: string;
  alt: string;
};

/**
 * The hero's fallback: the five category photographs.
 *
 * The hero shows featured pieces that can be bought today. On a catalogue with
 * none — a fresh production database seeded with reference data only, or a
 * week where every featured piece has sold — it shows these instead, so the
 * first screen is never empty and never shows a piece that cannot be bought.
 */
export const homeCategorySlides: HeroSlide[] = [
  {
    id: 'sarees',
    title: 'Sarees',
    detail: 'Painted end to end, pallu to border.',
    href: '/types/sarees',
    cta: 'See sarees',
    image: '/images/products/hero-sarees.jpg',
    alt: 'Hand-painted Kalamkari sarees',
  },
  {
    id: 'dupattas',
    title: 'Dupattas & Chunnis',
    detail: 'The same cloth, by either name.',
    href: '/types/dupattas',
    cta: 'See dupattas',
    image: '/images/products/hero-dupattas.jpg',
    alt: 'Hand-painted Kalamkari dupattas',
  },
  {
    id: 'blouses',
    title: 'Blouse Pieces',
    detail: 'Stitched or unstitched.',
    href: '/types/blouse-pieces',
    cta: 'See blouse pieces',
    image: '/images/products/hero-blouses.jpg',
    alt: 'Hand-painted Kalamkari blouse pieces',
  },
  {
    id: 'paintings',
    title: 'Paintings',
    detail: 'Narrative panels and framed work.',
    href: '/types/paintings',
    cta: 'See paintings',
    image: '/images/products/hero-paintings.jpg',
    alt: 'Hand-painted Kalamkari narrative panels',
  },
  {
    id: 'home-decor',
    title: 'Home Decor',
    detail: 'Cushions, runners, bedspreads.',
    href: '/types/home-decor',
    cta: 'See home decor',
    image: '/images/products/hero-home-decor.jpg',
    alt: 'Hand-painted Kalamkari home furnishings',
  },
];

export const homeHero = {
  eyebrow: `One of one · from ${site.location.town}`,
  heading: 'Hand-painted sarees, dupattas and panels',
  /**
   * The shopping promise first; the craft in one clause. Every clause is
   * stated elsewhere on the site (`whatIsKalamkari`, `process.ts`, the
   * one-of-one FAQ).
   */
  lead: 'Every piece is drawn by hand in our family workshop and coloured with natural dyes. There is only one of each — when it sells, it is gone.',
  /**
   * Four reasons to buy here, each a term the site already states and each
   * linking to the page that sets it out: shipping and returns from
   * `site.shipping` (the shipping page prints the same numbers), the
   * one-of-one rule, and the payment methods in the FAQ. The shipping
   * threshold is money, so the page formats it; nothing here divides by 100.
   */
  proof: [
    { value: 'Free', text: 'shipping in India above', href: '/shipping', price: site.shipping.freeAbove },
    { value: `${site.shipping.returnWindowDays} days`, text: 'to return an unworn piece', href: '/shipping#returns' },
    { value: '1 of 1', text: 'every piece, never reprinted', href: '/archive' },
    { value: 'UPI', text: 'cards and net banking, paid securely', href: '/faq#buying' },
  ],
  /** The second way in: what has just come off the line. */
  learnMore: {
    label: 'See new arrivals',
    href: '/collections/new-arrivals',
  },
  /**
   * Who made it, under the buttons. Every name is in `homeFamilyNote`: the two
   * founders and their three children.
   */
  signature: {
    text: 'Painted in one household — M Muni Reddy, M Rajeshwari and their three children.',
    link: { label: 'Meet the family', href: '/our-story' },
  },
  /** The carousel's name when it shows the store's best (signed) work. */
  carouselLabel: 'Best works',
  /** …and when there is too little of that on sale and it shows featured pieces. */
  featuredLabel: 'Featured pieces',
} as const;

/** "Shop by type": the five kinds of piece, under the hero. */
export const homeShopByType = {
  eyebrow: 'Shop by type',
  heading: 'What would you like to wear, or hang?',
} as const;

/**
 * The shelf's four views. Each is a rule over the catalogue, not a list of
 * picks — see `readShelfViews` in shelf-now.tsx — and each links to the shop
 * page that lists the same rule in full, so "See all" never lands somewhere
 * different. A view with nothing on sale is left out.
 */
export type ShelfTabId = 'new' | 'popular' | 'under' | 'work';

/** The "Under ₹15,000" view's ceiling, in paise: the top of the ₹5,000–₹15,000 band, less a paisa. */
export const SHELF_UNDER_PRICE = 1_500_000 - 1;

export const homeShelfTabs: {
  id: ShelfTabId;
  label: string;
  blurb: string;
  link: { label: string; href: string };
}[] = [
  {
    id: 'new',
    label: 'New arrivals',
    blurb: 'The pieces most recently finished in the workshop.',
    link: { label: 'Everything, newest first', href: '/shop?sort=newest' },
  },
  {
    /*
      "Most popular", not "best sellers": every piece is one of one, so no
      piece sells more than once. This view is ordered by how often a piece
      has been opened (`viewCount`), which is a real figure.
    */
    id: 'popular',
    label: 'Most popular',
    blurb: 'The pieces opened most often by visitors to the store.',
    link: { label: 'See everything on the shelf', href: '/shop' },
  },
  {
    id: 'under',
    label: 'Under ₹15,000',
    blurb: 'Pieces under ₹15,000, newest first — the easiest place to start, or to choose a gift.',
    link: { label: 'Everything under ₹15,000', href: `/shop?max=${1_500_000 - 1}&sort=newest` },
  },
  {
    /*
      Ordered by `craftDays`, the figure the product page prints. The blurb is
      completed from the pieces shown (their fewest and most days), so it can
      only state what the records say.
    */
    id: 'work',
    label: 'Most hand-work',
    blurb: 'The pieces with the most recorded days of drawing and dyeing.',
    link: { label: 'Everything, most hand-work first', href: '/shop?sort=craft' },
  },
];

/** The product rail under the hero. The count beside the heading is live. */
export const homeShelf = {
  eyebrow: 'Ready to send',
  heading: 'On the shelf now',
  lead: 'Each piece takes weeks, so the store holds only a few at a time. When one finds a home it moves to the archive.',
  empty: {
    heading: 'Nothing is on the shelf right now',
    body: 'Every finished piece has found a home. New work is added as it comes off the line — the archive shows what has been made.',
  },
} as const;

export const homeCollections = {
  eyebrow: 'Collections',
  heading: 'Three ways into the work',
} as const;

/** The heritage note and the colour explorer, one section. */
export const homeCraft = {
  eyebrow: 'Shop by colour',
  dyesHeading: 'Choose a piece by its dye',
  dyesLead:
    'Eight natural dyes, every one made in the workshop. Choose a colour to see the pieces on sale in it now.',
} as const;

/**
 * "Inside the atelier": the workshop, between the collections and the family.
 *
 * The six stages are read from `processPhases` (process.ts) — their numerals,
 * names and the question each answers — so this section cannot describe the
 * work differently from /process. Nothing here adds a step, a person or a
 * place.
 *
 * `media` is where the workshop's own photographs and films go, one per
 * stage, keyed by the phase id. Only the drawing stage has one today: the
 * store's photograph of M Viswanath Reddy drawing freehand (its caption is
 * the one the store gave with it). A stage without an entry shows its own
 * dye colour instead — never a stock or generated picture, because beside
 * the name of a step any photograph reads as this workshop doing it.
 */
/**
 * The craft, in one band near the foot of the home page: about a tenth of it.
 * The photograph is the workshop's own; the stage names and the step count
 * are read from `process.ts` by the component.
 */
/**
 * "Before you buy": the questions a buyer has at the point of deciding,
 * answered from `faq.ts` (`homeBuyingFaqs`). Nothing here answers anything.
 */
export const homeBeforeYouBuy = {
  eyebrow: 'Before you buy',
  heading: 'What people ask before they order',
  lead: 'One of each piece exists, so the family would rather answer a question now than take a piece back later.',
  /** Three facts from the answers beside them (colour-on-screen, payment, care). */
  facts: [
    'Photographed in daylight, without colour correction',
    'Card details go to Razorpay and never reach this site',
    'Washed in cold water with mild soap, never wrung',
  ],
  all: { label: 'Every question we are asked', href: '/faq' },
  ask: { label: 'Ask us something else', href: '/contact' },
} as const;

export const homeCraftBand = {
  eyebrow: 'How it is made',
  heading: 'Drawn with a pen. Dyed with plants.',
  lead: (steps: number) =>
    `Every piece goes through the same ${steps} steps by hand, in six stages, in this order.`,
  image: '/images/store/welcome-artisan.jpg',
  imageAlt: 'M Viswanath Reddy drawing a Kalamkari panel freehand with a bamboo pen in Srikalahasti',
  links: [
    { label: `The ${totalSteps} steps`, href: '/process' },
    { label: 'The craft', href: '/heritage' },
  ],
  /** Reading about the craft always ends in pieces (the heritage rule). */
  shop: { label: 'Shop pieces made this way', href: '/shop' },
} as const;
