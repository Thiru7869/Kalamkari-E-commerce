/**
 * Price, in bands rather than on a slider.
 *
 * A two-handle range slider is the default here and it is the wrong control
 * for this catalogue. It needs a custom `role="slider"` pair with correct
 * `aria-valuetext` to be usable at all without sight, it is a precision drag
 * on a touchscreen, and it invites a reader to tune a boundary to the rupee
 * across a catalogue of forty-three pieces where the gaps between prices are
 * thousands wide. Four bands are one tap and answer the question somebody
 * actually has.
 *
 * Struck against the real spread of the store — ₹1,450 to ₹68,000, median
 * around ₹11,500 — so each band holds a meaningful number of pieces rather
 * than splitting the range into four equal and mostly empty quarters.
 *
 * One list, read by the filter panel and by the price tags in the shop
 * header, so the two cannot offer different ranges.
 *
 * Paise, like all money in this codebase. `formatPrice` is the only place it
 * becomes text.
 */
export type PriceBand = { id: string; label: string; min?: number; max?: number };

export const PRICE_BANDS: PriceBand[] = [
  { id: 'under-5k', label: 'Under ₹5,000', max: 500_000 - 1 },
  { id: '5k-15k', label: '₹5,000 – ₹15,000', min: 500_000, max: 1_500_000 },
  { id: '15k-30k', label: '₹15,000 – ₹30,000', min: 1_500_000, max: 3_000_000 },
  { id: 'over-30k', label: '₹30,000 and above', min: 3_000_000 },
];

/**
 * Only the bands that can return something in the current scope, so a
 * category where everything is under ₹5,000 does not offer three dead options.
 */
export function bandsInScope(scopeMin: number, scopeMax: number): PriceBand[] {
  return PRICE_BANDS.filter(
    (band) => (band.min ?? 0) <= scopeMax && (band.max ?? Number.MAX_SAFE_INTEGER) >= scopeMin,
  );
}

/** The band the URL describes exactly, if it describes one. */
export function activeBand(min: number | undefined, max: number | undefined): PriceBand | undefined {
  return PRICE_BANDS.find((band) => band.min === min && band.max === max);
}
