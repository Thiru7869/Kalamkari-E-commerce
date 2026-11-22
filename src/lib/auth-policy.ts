/**
 * Sign-in rules that are decisions, kept as plain functions so they can be tested
 * without standing up Auth.js.
 */

/**
 * How long an emailed sign-in link stays valid. Auth.js defaults to 24 hours,
 * which leaves a working key to the account in an inbox all day; a person
 * signing in opens the message within minutes. Thirty is long enough for a slow
 * mail host and short enough that a forwarded or shoulder-surfed link is dead
 * by the time anyone could use it. A link is single-use regardless: the adapter
 * deletes the token when it is redeemed.
 */
export const MAGIC_LINK_MAX_AGE_SECONDS = 30 * 60;

/**
 * Whether a Google sign-in may proceed.
 *
 * The Google provider is configured with `allowDangerousEmailAccountLinking`, so
 * that somebody who first signed in with an emailed link and later uses Google
 * with the same address lands in one account instead of an `OAuthAccountNotLinked`
 * dead end. That is safe only because Google asserts the address is verified. If
 * a provider ever returned `email_verified: false`, linking on the address would
 * let whoever registered it there sign in as the existing customer. So the claim
 * is required to be exactly `true` — missing and false are both refused.
 */
export function googleEmailIsVerified(profile: { email_verified?: unknown } | null | undefined): boolean {
  return profile?.email_verified === true;
}
