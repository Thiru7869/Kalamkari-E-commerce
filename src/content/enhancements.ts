import { site } from './site';

/**
 * Wording for the small interactive pieces added across the site: the order
 * slip and gift tag, the checkout review sheet, the touch confirmations, the
 * footer lamp, the making book, the motif photographs and the store card.
 * Figures and names are never written here; they arrive from the order, the
 * catalogue or `site`.
 */
export const orderSlip = {
  heading: 'Your order slip',
  lead: 'A copy of what you ordered. Pull it down to tear it off.',
  merchant: site.name,
  orderWord: 'Order',
  shipping: 'Shipping',
  subtotal: 'Subtotal',
  total: 'Total',
  included: 'Included',
  footer: 'Prices include all taxes',
  ready: 'Ready',
  printing: 'Printing…',
  pull: 'Pull down to tear',
  print: 'Print the slip',
  again: 'Print it again',
  tear: 'Tear off the slip',
  payment: { COD: 'Cash on delivery', pending: 'Payment not yet received' },
} as const;

export const giftTag = {
  summary: 'Giving it as a present? Make a gift tag',
  lead: 'Sign your name, then download the tag and print it yourself. It stays on your device: nothing is sent to the store.',
  pad: 'Sign the gift tag',
  empty: 'Sign above',
  signed: 'Signed',
  undo: 'Undo',
  clear: 'Clear',
  download: 'Download the tag',
  line: 'Painted by hand, for you',
  from: `From ${site.name}, ${site.location.town}`,
  file: 'gift-tag',
} as const;

export const checkoutPeek = {
  trigger: 'Check your order again',
  title: 'Your order',
  back: 'Back to the form',
  show: 'See the pieces',
  hide: 'Hide the pieces',
  total: 'Total',
} as const;

export const touchCancel = {
  label: 'Slide to confirm cancellation',
  sending: 'Cancelling',
  done: 'Cancelled',
  or: 'or use the button below',
} as const;

export const holdCancel = {
  label: 'Hold to cancel the order',
  holding: 'Keep holding',
  done: 'Cancelling…',
  cannot: 'Cannot hold the button?',
  confirm: 'Confirm cancellation',
} as const;

export const lamp = { label: 'Workshop lamp', on: 'Light theme', off: 'Dark theme', hint: 'pull the cord' } as const;

export const makingBook = {
  eyebrow: 'Leaf through it',
  title: 'The making, page by page',
  lead: 'Turn a corner, or use the arrows.',
  cover: 'From plain cloth to a finished piece',
  turn: 'Turn the corner',
  end: 'Every step is described in full on the making page.',
  link: { label: 'Read every step', href: '/process' },
  previous: 'Previous page',
  next: 'Next page',
} as const;

export const motifGallery = {
  title: (motif: string) => `${motif} up close`,
  lead: 'Photographs of pieces that carry this motif. Open one to look at the drawing.',
} as const;

export const storeCard = {
  note: 'A drawing, not a map. Use Google Maps for directions.',
  river: (name: string) => `${name} river`,
  open: 'Open in Google Maps',
  copy: 'Copy the address',
  copied: 'Address copied',
  copyFailed: 'Could not copy. Select the address and copy it.',
} as const;

export const quickSave = {
  save: 'Save',
  saved: 'Saved',
  savedNote: 'Saved to your wishlist',
  removedNote: 'Removed from your wishlist',
  view: 'View wishlist',
  undo: 'Undo',
} as const;
