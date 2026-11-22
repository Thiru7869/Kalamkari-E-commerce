/**
 * Store decisions that code and copy both read, kept in a module of their own.
 *
 * They live here rather than in `site.ts` because `site.ts` is large — the
 * navigation, announcements and the Explore map — and a client component that
 * only needs "how many days is the return window" must not pull all of it into
 * the browser. `site.shipping.returnWindowDays` and `site.checkout.codMaxTotal`
 * still exist and read from here, so there is one place to change each.
 */

/**
 * Days after delivery within which a customer may open a return. The shipping
 * page, the return form and the check in `lib/returns.ts` all read this. 7 is
 * what the shipping page has always said.
 */
export const returnWindowDays = 7;

/**
 * The largest order, in paise, that may be paid for on delivery. `null` until
 * the store decides: with no value there is no limit, and none is invented.
 */
export const codMaxTotalPaise: number | null = null;
