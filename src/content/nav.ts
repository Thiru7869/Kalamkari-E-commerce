import type { NavItem } from './site';
import { heritageModules } from './heritage-modules';

/**
 * The header and the mobile drawer: five short doors, as the owner asked
 * (2026-11-30) — Shop (mega menu), New, About us, Heritage (a menu of the
 * heritage pages, the 23 steps among them) and Contact. The family page is
 * "About us" here and "Our family" on the page itself.
 *
 * There is no Home item. The wordmark is the home link on every page, and the
 * phone tab bar carries its own Home tab.
 */
export const mainNav: NavItem[] = [
  {
    label: 'Shop',
    href: '/shop',
    hint: 'Everything currently in the store',
    mega: { feature: { href: '/collections/premium', image: '/images/products/hero-paintings.jpg' } },
    children: [
      { label: 'Sarees', href: '/types/sarees', image: '/images/products/hero-sarees.jpg', hint: 'Painted end to end, pallu to border' },
      { label: 'Dupattas & Chunnis', href: '/types/dupattas', image: '/images/products/hero-dupattas.jpg', hint: 'The same cloth, by either name' },
      { label: 'Paintings', href: '/types/paintings', image: '/images/products/hero-paintings.jpg', hint: 'Narrative panels and framed work' },
      { label: 'Home Decor', href: '/types/home-decor', image: '/images/products/hero-home-decor.jpg', hint: 'Cushions, runners, bedspreads' },
      { label: 'Blouse Pieces', href: '/types/blouse-pieces', image: '/images/products/hero-blouses.jpg', hint: 'Stitched or unstitched' },
      { label: 'Premium', href: '/collections/premium', hint: 'Signed and exhibition grade' },
      { label: 'New Arrivals', href: '/collections/new-arrivals', hint: 'Newest off the line' },
      { label: 'All collections', href: '/collections', hint: 'Featured, premium and new work' },
    ],
  },
  {
    label: 'New',
    href: '/collections/new-arrivals',
    hint: 'The newest pieces off the line',
  },
  {
    label: 'About us',
    href: '/our-story',
    hint: 'The family behind the kalam',
  },
  {
    label: 'Heritage',
    href: '/heritage',
    hint: 'How Kalamkari is drawn and dyed, and the history behind it',
    children: heritageModules
      .filter((m) => m.href !== '/our-story')
      .map((m) => ({ label: m.title, href: m.href, image: m.image, hint: m.intro })),
  },
  {
    label: 'Contact',
    href: '/contact',
    hint: 'Ask the family a question',
  },
];
