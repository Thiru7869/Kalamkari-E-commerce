/**
 * The cross-request data cache for catalogue reads on the home page.
 *
 * Tagged reads (`unstable_cache(..., { tags: [CATALOGUE_TAG] })`) are dropped by
 * `revalidateTag(CATALOGUE_TAG)` from every write that changes what is on sale:
 * admin product edits (`revalidateCatalogue`), checkout, customer cancellation.
 * Anything that changes stock without calling it (the unpaid-order expiry cron,
 * an admin status change) is bounded by the short lifetime below, and the
 * product page and checkout always read stock live, so a stale card can never
 * sell a piece twice.
 */
export const CATALOGUE_TAG = 'catalogue';
export const HOME_CACHE_SECONDS = 60;
