import { site } from './site';

/**
 * The rows under the buy button. Read from `site`, so they cannot disagree with
 * /shipping or the footer.
 */
export const buyBox = {
  shipsFrom: site.location.town,
  soldBy: site.name,
  returns: `${site.shipping.returnWindowDays} days, if unworn`,
  payment: 'Secure: UPI, cards, net banking',
} as const;
