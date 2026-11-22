/**
 * Whether the optional, cookieless visitor counter is switched on.
 *
 * Off unless `NEXT_PUBLIC_ANALYTICS=1`. It is read at build time (the
 * `NEXT_PUBLIC_` prefix inlines it), which is what lets the privacy page and the
 * loader agree: the sentence on the page and the script in the browser are both
 * decided by this one function, so the page cannot say "no analytics" while a
 * script runs.
 */
export function analyticsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NEXT_PUBLIC_ANALYTICS === '1';
}

/**
 * A page address with the query string and fragment removed.
 *
 * A URL on this site can carry something personal in its query: an order
 * reference, a search, a signed unsubscribe token. The counter records the page
 * that was viewed, not what was typed into it, so every event's URL passes
 * through here before it leaves the browser.
 */
export function stripQueryAndHash(url: string): string {
  return url.split('#')[0].split('?')[0];
}

/**
 * Whether the visitor has asked not to be measured, through the browser's
 * Do Not Track or Global Privacy Control signal. Honoured although the counter
 * is cookieless and anonymous: it costs nothing and nobody should have to ask twice.
 */
export function visitorOptedOut(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean }): boolean {
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
}
