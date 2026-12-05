/**
 * How often the opening (curtain, then welcome scroll) is shown: on a first
 * visit, and again only after a long absence. It used to play on every full page
 * load, which put eight seconds between a returning shopper and the shop.
 */

/** When the opening was last shown, as `Date.now()` in `localStorage`. */
export const INTRO_SEEN_KEY = 'svl_intro_seen';
/** Turns the opening off altogether; the browser tests and audits store it. */
export const INTRO_OFF_KEY = 'svl_intro_off';
export const INTRO_REPEAT_DAYS = 30;

/**
 * Runs before first paint (root layout), so a returning visitor never sees the
 * server-rendered curtain flash. It only reads; `SiteIntro` records a showing,
 * so a first load on a page without the opening does not use it up. If storage
 * is unavailable the opening shows, as it would to a first-time visitor.
 *
 * Written out in full: the first production build of a wording assembled from the
 * constants served it with a few characters missing, so the whole pre-paint
 * script stopped parsing although the unit test of the source passed. The cause
 * was not established. The test pins this text to the constants, and
 * `scripts/e2e/specs/discovery.mjs` checks what a build actually serves.
 */
export const introBootScript =
  "try{var l=localStorage,s=+l.getItem('svl_intro_seen'),o=l.getItem('svl_intro_off');if(o||(s>0&&Date.now()-s<2592000000)){document.documentElement.dataset.intro='off'}}catch(e){}";
