/**
 * Single source of truth for business identity. Nothing here is invented —
 * every field is either given by the store or verifiable publicly.
 * If a fact is not known, it is absent rather than guessed.
 */

import { codMaxTotalPaise, returnWindowDays } from '@/content/policy';

export const site = {
  name: 'Sri Vijaya Lakshmi Fine Kalamkari Arts',
  shortName: 'Sri Vijaya Lakshmi',
  /** Used in the PWA manifest and app-shell header where space is tight. */
  initials: 'SVL',

  tagline: 'Hand-painted Kalamkari from Srikalahasti. Natural colours only.',

  /**
   * The one-paragraph description used for meta tags and the fold of the home
   * page. Deliberately concrete: what, where, by whom, and the single claim
   * that actually separates this store from most sellers using the word
   * "Kalamkari".
   */
  description:
    'A family store in Srikalahasti painting Kalamkari entirely by hand — bamboo kalam, fermented iron black, madder red, indigo blue. No blocks, no screens, no chemical colour.',

  location: {
    /** The street address as printed on the store's visiting card. */
    street: 'D.No. 15-890, B.P. Agraharam',
    town: 'Srikalahasti',
    district: 'Tirupati district',
    state: 'Andhra Pradesh',
    country: 'India',
    postalCode: '517644',
    /** The river the cloth is washed in, a short walk from the store. */
    river: 'Swarnamukhi',
    mapsUrl: 'https://share.google/2iYXirpwHrVODzbdZ',
  },

  /**
   * Published contact channels.
   *
   * Each is empty until the store supplies the real value. Empty is the safe
   * state, not a broken one: every consumer reads these through the helpers at
   * the foot of this file, and a channel with no value simply does not render —
   * the same rule `social` already follows. A half-filled `tel:` link or an
   * address nobody reads is worse than an absent one, because a visitor who
   * writes to it believes they have reached the store.
   *
   * The contact form at /contact works regardless and is never hidden, so
   * there is always at least one way through to the family.
   */
  contact: {
    /**
     * Published store email.
     *
     * Supplied by the store on 2026-08-10 and corroborated by the SMTP account
     * the site already authenticates with, so this is the address the family
     * actually reads rather than one built from the domain.
     */
    email: 'vijayalakshmifinekalamkariarts@gmail.com',
    /** Telephone, in the form it should be displayed, e.g. '+91 98765 43210'. */
    phone: '',
    /** Digits only, country code first — used to build the wa.me deep link. */
    whatsapp: '',
  },

  /**
   * Who the seller is, in law, and who handles complaints.
   *
   * Every field is empty until the store supplies the real value, and nothing
   * here is a guess: a registered name, a GSTIN or a grievance officer that was
   * made up to fill a page is worse than a page that says nothing. Read through
   * `businessDetails()` and `grievanceDetails()` at the foot of this file, which
   * return `null` for anything not published, so a block renders only when it
   * has something true to say.
   */
  business: {
    /** The legal or trading name the store is registered under, if different from `name`. */
    legalName: '',
    /** The registered address, one line per array entry. */
    registeredAddress: [] as string[],
    /** GST registration number. Leave empty if the store is not registered. */
    gstin: '',
    /** The person who receives complaints. */
    grievanceOfficer: '',
    /** Where complaints are sent: an email address or a phone number. */
    grievanceContact: '',
    /** How quickly a complaint is acknowledged, e.g. 'within 48 hours'. */
    grievanceResponse: '',
  },

  /**
   * True while the store is still being set up. The production deployment then
   * builds with a warning, instead of failing, for what is not supplied yet:
   * the site URL, mail, Upstash and `business` above. Database, AUTH_SECRET,
   * payment and assistant checks still fail the build, and a live Razorpay key
   * switches every check back on. Set to false before taking real orders.
   */
  prelaunch: true as boolean,

  hours: {
    /** Published opening time. Closing time is not publicly listed, so the
     *  copy says "most days until evening" rather than inventing one. */
    opens: '09:30',
    note: 'Open most days from 9:30 in the morning. The store is a working home — a message before you travel means someone will be free to sit with you.',
  },

  social: {
    instagram: '',
    facebook: '',
    youtube: '',
  },

  /** Craft facts used across the site. Each is defensible. */
  craft: {
    steps: 23,
    /** Days the fermented iron liquor (kasim) must sit before it will strike. */
    kasimFermentDays: 21,
    /** Typical wash cycles a finished piece passes through. */
    washCycles: 20,
    /** Realistic range for a full saree, start to finish. */
    sareeDaysMin: 15,
    sareeDaysMax: 45,
  },

  shipping: {
    /** Free shipping threshold in paise. */
    freeAbove: 300000,
    flatRate: 15000,
    domesticDays: '4–7 working days',
    /** What "working days" means, said wherever a number of them is promised. */
    workingDaysNote: 'Working days do not include Sundays or public holidays.',
    note: 'Every piece is checked, folded in unbleached muslin and dispatched from Srikalahasti.',
    /** Days after delivery within which a return may be opened. Set in `content/policy.ts`. */
    returnWindowDays,
  },

  /**
   * Checkout rules the store may choose to set. `codMaxTotal` is the largest
   * order, in paise, payable on delivery; `null` means no limit. Set in
   * `content/policy.ts`; read it through `codMaxTotal()` in `lib/checkout-rules.ts`.
   */
  checkout: {
    codMaxTotal: codMaxTotalPaise,
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Contact channels                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Read a contact channel, or `null` when the store has not published one.
 *
 * Everything that renders a contact detail goes through these rather than
 * touching `site.contact` directly, so an unfilled field can never reach the
 * page as an empty `mailto:` or a dead `tel:`. Callers are expected to omit
 * the whole block when they get `null`.
 */
export function contactEmail(): string | null {
  return site.contact.email.trim() || null;
}

export function contactPhone(): string | null {
  return site.contact.phone.trim() || null;
}

/** Full `wa.me` deep link, or null. Strips anything that is not a digit. */
export function whatsappHref(): string | null {
  const digits = site.contact.whatsapp.replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}

/** The seller's registered identity, or null when none of it is published. */
export function businessDetails(): {
  legalName: string | null;
  address: string[];
  gstin: string | null;
} | null {
  const legalName = site.business.legalName.trim() || null;
  const address = site.business.registeredAddress.map((line) => line.trim()).filter(Boolean);
  const gstin = site.business.gstin.trim().toUpperCase() || null;
  return legalName || address.length || gstin ? { legalName, address, gstin } : null;
}

/** Who handles complaints, or null unless there is a person and a way to reach them. */
export function grievanceDetails(): { officer: string; contact: string; response: string | null } | null {
  const officer = site.business.grievanceOfficer.trim();
  const contact = site.business.grievanceContact.trim();
  if (!officer || !contact) return null;
  return { officer, contact, response: site.business.grievanceResponse.trim() || null };
}

/** True when at least one direct channel is published besides the form. */
export function hasDirectContactChannel(): boolean {
  return Boolean(contactEmail() || contactPhone() || whatsappHref());
}

/** Published social links only. An unset handle does not render. */
export function socialLinks(): { label: string; href: string }[] {
  const entries: [string, string][] = [
    ['Instagram', site.social.instagram],
    ['Facebook', site.social.facebook],
    ['YouTube', site.social.youtube],
  ];
  return entries
    .filter(([, href]) => href.trim())
    .map(([label, href]) => ({ label, href: href.trim() }));
}

/* -------------------------------------------------------------------------- */
/* The announcement bar                                                       */
/* -------------------------------------------------------------------------- */

/**
 * What the bar above the header says.
 *
 * It states the two things a buyer decides on before reading anything else —
 * what shipping costs and how long it takes — and both are read from
 * `site.shipping`, so the bar, the shipping page and the product page cannot
 * disagree. It used to scroll eight lines, six of which were craft slogans that
 * the pages below already argue at length; a bar that moves and repeats the
 * page is a bar people learn to close. The wording of the delivery clause is the
 * shipping page's own: the time runs from dispatch, not from the order.
 */
export const announcement = {
  shipping: `Free shipping in India above ₹${(site.shipping.freeAbove / 100).toLocaleString('en-IN')}`,
  /** Hidden on a phone, where both clauses would wrap to three lines. */
  delivery: `Delivery usually ${site.shipping.domesticDays} from dispatch`,
} as const;

/**
 * What the search field says before anything is typed.
 *
 * One static line naming the three things the catalogue is searchable by — the
 * kind of piece, the cloth and the motif. It used to type through fourteen
 * phrases on a timer; the words themselves were the information, and a
 * placeholder that moves under a visitor's eye is decoration. Each of the three
 * terms returns results against the catalogue: a placeholder that suggests a
 * search with nothing behind it is a small lie.
 */
export const searchPlaceholder = 'Search sarees, cloths or motifs';

export type NavItem = {
  label: string;
  href: string;
  /** Shown in the mega-menu / mobile drawer under the label. */
  hint?: string;
  /** The photograph the desktop menu previews when this child is pointed at. */
  image?: string;
  children?: NavItem[];
  /**
   * Render the children as a wide panel on desktop instead of a short list.
   * The mobile drawer ignores it and lists the children as before.
   */
  mega?: {
    /** The child to feature as an image tile; matched by `href`. */
    feature: { href: string; image: string };
  };
};

export const shopCategories = [
  { slug: 'sarees', label: 'Sarees', hint: 'Painted end to end, pallu to border' },
  { slug: 'dupattas', label: 'Dupattas', hint: 'Chunnis and stoles' },
  { slug: 'blouses', label: 'Blouses', hint: 'Painted blouse pieces, stitched or unstitched' },
  { slug: 'paintings', label: 'Paintings', hint: 'Narrative panels and framed work' },
  { slug: 'home-decor', label: 'Home Decor', hint: 'Cushions, runners, bedspreads, panels' },
] as const;

/**
 * The phone tab bar: the four things done most often while shopping.
 *
 * Search opens the search panel rather than navigating, so it has no `href`.
 * Story, Process, Custom, Journal, Visit and Account live in the menu drawer.
 * (`MobileTabBar` holds its own copy of this list with the icon components.)
 */
export const mobileTabs = [
  { label: 'Home', href: '/', icon: 'home' },
  { label: 'Shop', href: '/shop', icon: 'grid' },
  { label: 'Search', href: null, icon: 'search' },
  { label: 'Wishlist', href: '/wishlist', icon: 'heart' },
  { label: 'Bag', href: '/cart', icon: 'bag' },
] as const;

export const footerNav = [
  {
    title: 'Shop',
    links: [
      { label: 'Sarees', href: '/types/sarees' },
      { label: 'Dupattas & Chunnis', href: '/types/dupattas' },
      { label: 'Paintings', href: '/types/paintings' },
      { label: 'Home Decor', href: '/types/home-decor' },
      { label: 'Blouse Pieces', href: '/types/blouse-pieces' },
      { label: 'Everything', href: '/shop' },
    ],
  },
  {
    title: 'Collections',
    links: [
      { label: 'Featured Sarees', href: '/collections/featured-sarees' },
      { label: 'Premium', href: '/collections/premium' },
      { label: 'New Arrivals', href: '/collections/new-arrivals' },
      { label: 'All Collections', href: '/collections' },
      { label: 'Sold Archive', href: '/archive' },
    ],
  },
  {
    title: 'The Craft',
    links: [
      { label: 'What is Kalamkari?', href: '/process#what-is-kalamkari' },
      { label: 'The 23 Steps', href: '/process' },
      { label: 'Heritage of Kalamkari', href: '/heritage' },
      { label: 'Natural Dyes', href: '/process#dyes' },
      { label: 'Our Story', href: '/our-story' },
      { label: 'Journal', href: '/journal' },
    ],
  },
  {
    title: 'Help',
    links: [
      { label: 'Questions', href: '/faq' },
      { label: 'Care & Washing', href: '/care' },
      { label: 'Shipping & Returns', href: '/shipping' },
      { label: 'Track an Order', href: '/orders/track' },
      { label: 'Visit & Contact', href: '/contact' },
      { label: 'Your Account', href: '/account' },
      { label: 'Wishlist', href: '/wishlist' },
    ],
  },
] as const;
