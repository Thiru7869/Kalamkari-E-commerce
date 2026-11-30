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

/**
 * Minutes an online order may wait for payment before its pieces go back on
 * sale. Checkout takes a one-of-one piece off sale the moment an online order
 * is placed; a visitor who closes the payment window would otherwise hold it
 * forever. Razorpay is asked first, so an order with a captured or authorised
 * payment is never released. A payment that still arrives afterwards is
 * recorded as a late payment and the store is alerted (`order-payment.ts`).
 *
 * 60 is a starting value chosen in code, not a store decision; change it here.
 * The job that applies it runs on the schedule in `vercel.json`, so the real
 * hold is this plus up to one schedule interval.
 */
export const unpaidOrderHoldMinutes = 60;

/**
 * How many cash-on-delivery orders one email address may have
 * open (confirmed, in production, packed or shipped) at once. Cash on delivery takes a
 * one-of-one piece off sale with no money moved, so this is the brake on a run
 * of fake orders. 3 is a starting value chosen in code, not a store decision:
 * a real customer with more than three undelivered COD orders is rare, and is
 * asked to pay online or write in. Change it here; the checkout reads it.
 */
export const codMaxOpenOrdersPerContact = 3;
