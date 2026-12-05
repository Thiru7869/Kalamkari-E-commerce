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
    detail: 'Painted from pallu to border.',
    href: '/types/sarees',
    image: '/images/products/hero-sarees.jpg',
    alt: 'Hand-painted Kalamkari sarees',
  },
  {
    id: 'dupattas',
    title: 'Dupattas & Chunnis',
    detail: 'Hand-painted drapes.',
    href: '/types/dupattas',
    image: '/images/products/hero-dupattas.jpg',
    alt: 'Hand-painted Kalamkari dupattas',
  },
  {
    id: 'blouses',
    title: 'Blouse Pieces',
    detail: 'Stitched and unstitched.',
    href: '/types/blouse-pieces',
    image: '/images/products/hero-blouses.jpg',
    alt: 'Hand-painted Kalamkari blouse pieces',
  },
  {
    id: 'paintings',
    title: 'Paintings',
    detail: 'Story panels and framed art.',
    href: '/types/paintings',
    image: '/images/products/hero-paintings.jpg',
    alt: 'Hand-painted Kalamkari narrative panels',
  },
  {
    id: 'home-decor',
    title: 'Home Decor',
    detail: 'Cushions, runners and bedspreads.',
    href: '/types/home-decor',
    image: '/images/products/hero-home-decor.jpg',
    alt: 'Hand-painted Kalamkari home furnishings',
  },
];

/**
 * The opening curtain and the one welcome message after it (`site-intro.tsx`).
 * The two never say the same thing: the curtain names the store and the town,
 * the message greets and offers a way in.
 */
export const siteIntro = {
  name: site.name,
  line: `Hand-painted in ${site.location.town}`,
  skip: 'Click anywhere to enter',
  welcome: {
    eyebrow: 'Namaskaram',
    title: 'Thank you for visiting',
    body: 'Each piece is one of a kind. Please take your time.',
    cta: { label: 'Explore the collection', href: '/shop' },
    secondary: { label: 'Contact us', href: '/contact' },
  },
} as const;

export const homeHero = {
  eyebrow: `A family workshop in ${site.location.town}`,
  heading: 'Painted by hand. Coloured by nature.',
  /**
   * The family speaking, in everyday words (the store's wish, 2026-12-01):
   * hand-painted only, natural colours only, one of each.
   */
  lead: 'We paint every Kalamkari piece by hand and use only natural colours. No two are the same, so each saree, dupatta or painting you see here is the only one.',
  /**
   * Four reasons to buy here, each a term the site already states and each
   * linking to the page that sets it out: shipping and returns from
   * `site.shipping` (the shipping page prints the same numbers), the
   * one-of-one rule, and the payment methods in the FAQ. The shipping
   * threshold is money, so the page formats it; nothing here divides by 100.
   */
  proof: [
    { text: 'Free shipping in India above', href: '/shipping', price: site.shipping.freeAbove },
    { text: `${site.shipping.returnWindowDays} days to return an unworn piece`, href: '/shipping#returns' },
    { text: 'One of one, never reprinted', href: '/archive' },
    { text: 'UPI, cards and net banking', href: '/faq#buying' },
  ],
  /** The second way in: what has just come off the line. */
  learnMore: {
    label: 'See new arrivals',
    href: '/collections/new-arrivals',
  },
  /**
   * Who started it, under the buttons. M Muni Reddy has died and M
   * Rajeshwaramma has not (the store, 2026-12-01): "late" sits on his name
   * alone, and nothing here may speak of him in the present tense.
   */
  signature: {
    text: 'M Rajeshwaramma started this work with her husband, the late M Muni Reddy. Today their children help carry it forward.',
    link: { label: 'Meet our family', href: '/our-story' },
  },
  /** The carousel's name when it shows the store's best (signed) work. */
  carouselLabel: 'Best works',
  /** …and when there is too little of that on sale and it shows featured pieces. */
  featuredLabel: 'Featured pieces',
} as const;

/**
 * The home page's sections, for the dots down the right edge (`section-dots.tsx`).
 * Each `id` is on the section or its heading in `app/page.tsx`.
 */
export const homeSections = [
  { id: 'home-heading', label: 'Top' },
  { id: 'types-heading', label: 'Shop by type' },
  { id: 'shelf-heading', label: 'On the shelf' },
  { id: 'home-colours', label: 'Colours' },
  { id: 'craft-band-heading', label: 'The craft' },
  { id: 'heritage-line', label: 'Heritage' },
  { id: 'family-heading', label: 'Our family' },
  { id: 'before-you-buy-heading', label: 'Before you buy' },
] as const;

/** "Shop by type": the five kinds of piece, under the hero. */
export const homeShopByType = {
  eyebrow: 'Shop by type',
  heading: 'Find your piece',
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
    blurb: 'Our latest finished work.',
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
    blurb: 'What visitors look at most.',
    link: { label: 'See everything on the shelf', href: '/shop' },
  },
  {
    id: 'under',
    label: 'Under ₹15,000',
    blurb: 'Pieces under ₹15,000, newest first. A good place to start, or to find a gift.',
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
    blurb: 'The pieces that took us the most days.',
    link: { label: 'Everything, most hand-work first', href: '/shop?sort=craft' },
  },
];

/** The product rail under the hero. The count beside the heading is live. */
export const homeShelf = {
  eyebrow: 'Ready to send',
  heading: 'Available now',
  lead: 'Each piece takes time to paint, so we only have a few at once.',
  empty: {
    heading: 'Nothing is on the shelf right now',
    body: 'Every finished piece has found a home. New work is added as it comes off the line — the archive shows what has been made.',
  },
} as const;

export const homeCollections = {
  eyebrow: 'Collections',
  heading: 'Three ways into the work',
} as const;

/**
 * The colours section: the heading over the same dye pots the type pages show.
 * Each colour's account is `colourStories` in process.ts; nothing is retyped.
 */
export const homeColours = {
  eyebrow: 'Colours',
  title: 'The colours on these pieces',
  lead: 'Every colour here was boiled, fermented or dipped from something that grew or rusted. Choose one to see how it is made.',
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
 * The stage names and the step count are read from `process.ts` by the
 * component. Nothing here says where or by whom the film was made.
 */
/**
 * "Before you buy": the questions a buyer has at the point of deciding,
 * answered from `faq.ts` (`homeBuyingFaqs`). Nothing here answers anything.
 */
export const homeBeforeYouBuy = {
  heading: 'Before you order',
  lead: 'There is only one of each piece, so please ask us anything before you buy.',
  shop: { label: 'Shop all pieces', href: '/shop' },
  all: { label: 'See all questions', href: '/faq' },
  ask: { label: 'Ask us a question', href: '/contact' },
} as const;

/**
 * The heritage pages as stops on one pen line, after the craft band. The pages
 * and their sentences are `heritageModules`; nothing about them is retyped.
 */
export const homeHeritage = {
  heading: 'The story behind the cloth',
  explore: 'Open this chapter',
  all: { label: 'All Heritage', href: '/heritage' },
} as const;

export const homeCraftBand = {
  heading: 'How we make it',
  lead: (steps: number) => `Every piece goes through ${steps} steps, all done by hand.`,
  stageSteps: (steps: number) => `${steps} ${steps === 1 ? 'step' : 'steps'}`,
  video: '/video/opening.mp4',
  videoLabel: 'Film of a Kalamkari drawing and a bamboo pen',
  links: [
    { label: `The ${totalSteps} steps`, href: '/process' },
  ],
  /** Reading about the craft always ends in pieces (the heritage rule). */
  shop: { label: 'Shop pieces made this way', href: '/shop' },
} as const;
