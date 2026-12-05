import { site } from './site';
import { totalSteps } from './process';

/**
 * The rest of the store, in groups, at the foot of /collections. Every line says
 * what the destination page already holds; nothing here is a new claim.
 */
export type ExploreGroup = {
  title: string;
  links: { label: string; href: string; hint: string }[];
};

export const exploreGroups: ExploreGroup[] = [
  {
    title: 'The work',
    links: [
      { label: 'Everything in the store', href: '/shop', hint: 'Filter by type, cloth, colour and price' },
      { label: 'Sold archive', href: '/archive', hint: 'Pieces that have found a home' },
      { label: 'Designs and motifs', href: '/heritage/motifs', hint: 'What each subject shows, and the pieces that carry it' },
    ],
  },
  {
    title: 'The craft',
    links: [
      { label: `The ${totalSteps} steps`, href: '/process', hint: 'From plain cloth to finished piece, in order' },
      { label: 'Natural colours', href: '/heritage/colours', hint: 'Where each colour comes from' },
      { label: 'Our family', href: '/our-story', hint: `The people who draw, in ${site.location.town}` },
    ],
  },
  {
    title: 'Before you buy',
    links: [
      { label: 'Care and washing', href: '/care', hint: 'How to look after naturally dyed cloth' },
      { label: 'Shipping and returns', href: '/shipping', hint: 'Delivery times, charges and the return window' },
      { label: 'Questions', href: '/faq', hint: 'Buying, orders and the craft' },
    ],
  },
];
