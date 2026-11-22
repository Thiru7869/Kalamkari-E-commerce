# Frontend excellence work — change log

Each entry: what changed, why, how it was verified, and what is still open.
"Code-verified" means unit tests, integration tests, `tsc`, `next lint` or the audit
scripts. "Browser-verified" means observed in a real browser. "Device-verified" means
observed on a physical phone or with assistive technology. Nothing is claimed beyond
the level stated.

## Baseline (before any change)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| `next lint` | clean |
| `npm test` | 13 files, 190 tests passed |
| `npm run audit:contrast` / `audit:ink` | all pairs meet target |
| `npx next build` | success, 89 pages (the first two attempts failed, see note) |

Build sizes (`First Load JS`): shared 103 kB; `/` 197 kB; `/product/[slug]` 178 kB;
`/shop` 177 kB; `/process` 195 kB; `/our-story` 184 kB; `/checkout` 165 kB;
middleware 81.3 kB. Full table: scratchpad `baseline-build.log`.

Note: the first baseline build raced a concurrent `tsc` and `vitest` over `.next` and
failed with `PageNotFoundError`; the second failed on a corrupted `.next`. A clean
`.next` and nothing else running produced the baseline above.

## WP1 — Safety and correctness

### 1.1 `callbackUrl` open redirect — DONE (code-verified)

- **Bug (confirmed by reading):** `signin/page.tsx` called `redirect(callbackUrl || '/account')`
  with the raw query string, so a signed-in visitor following
  `/signin?callbackUrl=https://elsewhere.example` was sent off-site.
  Auth.js's own `signIn({ redirectTo })` already refuses cross-origin targets;
  only the page-level `redirect()` was exposed.
- **Files:** `src/lib/safe-redirect.ts` (new), `src/lib/safe-redirect.test.ts` (new, 21 tests),
  `src/app/signin/page.tsx`.
- **Fix:** `safeCallbackPath()` accepts only a single-slash path; refuses `//`, `/\`,
  schemes, encoded forms, control characters and over-long values; falls back to
  `/account`. Used for both the redirect and the sign-in target.
- **Open:** runtime check that a signed-in visit to `/signin?callbackUrl=https://…`
  lands on `/account` (browser).

### 1.3 Guest wishlist — DONE (code- and integration-verified)

- **Bug (confirmed by reading):** `toggleWishlist` returned "Sign in to save pieces…" to
  anyone not signed in, so every heart on every card was a rejection for guests.
- **Files:** `src/lib/guest-wishlist.ts` (new, pure), `src/lib/guest-wishlist.test.ts`
  (new, 12 tests), `src/lib/guest-wishlist.int.test.ts` (new, 13 tests against a real
  Postgres), `src/lib/cart.ts` (`readGuestWishlist`, guest branch of `getWishlistIds`,
  `mergeGuestWishlist`), `src/app/actions/cart.ts` (guest branch of `toggleWishlist`),
  `src/auth.ts` (merge in the `signIn` event), `src/app/wishlist/page.tsx`.
- **Design:** `svl_wish` cookie of product ids, newest first, capped at 50, httpOnly,
  lax, 60 days. Written only inside the Server Action; read path never writes. The
  product is checked against the database before an id is stored. Adding past the cap is
  refused (never evicts); removing always works. On sign-in the list is merged with
  `createMany({ skipDuplicates })`, only for ACTIVE products, then the cookie is deleted.
  A failing wishlist merge cannot block sign-in or the cart merge. No schema change.
  The signed-in path is unchanged and tested.
- **Open:** browser check of the heart on a card and the guest wishlist page;
  Auth.js sign-in merge exercised end to end (the event wiring itself is not covered by
  the integration test, which calls `mergeGuestWishlist` directly).
- **Docs:** `CLAUDE.md` cookie table to be updated in WP4.

### 1.5 Route loading states — DONE (code-verified)

- **Files:** `src/components/ui/page-skeletons.tsx` (new); `loading.tsx` added for
  `shop/[[...category]]`, `product/[slug]`, `search`, `account`, `wishlist`.
- Shapes use the real card ratio (5:6) and `PRODUCT_GRID_GAP`; each announces once via
  `role="status"`; the grey boxes are `aria-hidden`.
- **Open:** whether the skeletons match the loaded layout without shift (browser);
  the product route is statically generated so its skeleton will rarely show.

### 1.2 Checkout and form value preservation — DONE in Phase 5 (browser-verified)

> **Update.** Confirmed in a browser during Phase 5 final verification: a mistyped phone
> number emptied every other checkout field. Fixed for the checkout and for seven other
> forms through `useRetainedSubmit` with `method="post"`; see "Forms that must keep what
> was typed" in `CLAUDE.md`. Pinned by `retained-submit.test.ts`. The notes below are the
> original pre-fix record and are kept as history.

- **Suspected bug:** `CheckoutState` carries no submitted values and the inputs are
  uncontrolled with `defaultValue` from the saved address only. React 19 resets
  uncontrolled fields after a `<form action>` completes, which would wipe a visitor's
  entries on any validation error.
- **Confirmed so far:** source level only (state shape, `defaultValue` usage).
- **Not yet confirmed in a browser**, so no fix has been written, as instructed.

### 1.4 Scroll restoration — NOT STARTED (blocked on confirmation)

- **Suspected bug:** `smooth-scroll-provider.tsx` calls `scrollTo(0)` on every pathname
  change, including back and forward. Needs a browser to confirm.

## Environment incident (mine)

- `npm run dev` (port 3000) was already running against the same `.next` directory.
  My baseline `npx next build` overwrote its build output, so product pages on that dev
  server now return 500 (`webpack-runtime.js … reading 'call'`). The cure is to restart
  the dev server, which regenerates `.next`.
- I started `npx next start -p 3100` for a browser reproduction. It also served broken
  output once the dev server rewrote `.next`. It is still listening on 3100; I was not
  permitted to stop it, so it needs to be stopped by you (see report).
- Consequence for later: `audit:layout` needs a production build served by `npm start`,
  which cannot coexist with `npm run dev` on one `.next`.
- **Recovery:** the user authorised stopping my port 3100 server (PIDs 19168, 8240);
  done, and port 3100 is confirmed closed. The user restarts their own dev server on
  port 3000. Agreed rules from here: no production build while the dev server is
  active; the 1.2 and 1.4 reproductions run against the user's dev server; for
  `audit:layout` the dev server is stopped first, then a clean build and `npm start`.
- Baseline bundle measurements are preserved above and must not be overwritten:
  shared JS 103 kB, `/` 197 kB, `/product/[slug]` 178 kB.

## Current verification status (after WP1 code work)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| `next lint` | clean |
| `npm test` | 15 files, 223 tests passed (baseline 190, +33 new) |
| `npm run test:integration` | 5 files, 142 tests passed (13 new) |
| `audit:contrast`, `audit:ink` | pass |
| `audit:layout`, `smoke`, browser checks | not run (no clean server) |

---

# Phase 5 — presentation, removals and accessibility

Presentation only. No change to auth, checkout, payments, inventory, orders or the schema; no migration.

## Removed (and why each did not earn its place)

| Removed | Reason | Where its content went |
| --- | --- | --- |
| Chat assistant "Lakshmi", `/api/assistant`, `@anthropic-ai/sdk`, `ANTHROPIC_API_KEY`, the `assistant` rate limit | A generative feature the store did not need to operate; a second route to answers the pages already give | Twelve true answers moved into `src/content/faq.ts`, wording changed from chat voice to plain statements |
| Typewriter search placeholder | Moving text in the first input a visitor reaches | One static line, `searchPlaceholder` |
| Marquee announcement | Moved, needed a pause control, carried eight lines | One static line stating the shipping threshold and delivery window |
| Story cards inside the product grid | The grid is for buying | The two bands below the grid already read `heritageModules` |
| Back-to-top and the floating cluster | Pointless once the assistant went | WhatsApp button kept only on `/journal`, `/contact`, `/custom` |
| Explore menu | A second map of the site beside the header and footer | Collections is a child of the Shop menu |
| Footer giant wordmark and gradient rule | Decoration; the name was set twice | The name appears once, as text |

## Changed

- **Navigation:** four doors (Shop, Heritage, Our Story, Commission). Footer is three groups (Shop, The Craft, Help). A desktop account link was added to the header.
- **Product card:** image, name, price, cloth, one availability line. Summary, days-by-hand and painter lines removed.
- **Product page:** delivery counted from dispatch (matching `/shipping`), a returns summary reading `site.shipping.returnWindowDays`, and the "Not sure?" box links to the hand-versus-printed checks.
- **Heritage hub** ends with links into pieces.
- **Touch targets:** 44px on coarse pointers for filter chips, the filter button, sort and applied-filter chips; 36px with a mouse.

## Accessibility (axe-core 4.14, WCAG 2.0/2.1/2.2 A and AA)

Run with the `axe-core` already in `node_modules`, against `npm start`, on 26 routes (24 public, 2 signed-in) at 390 and 1280px in both themes: 104 page renders.

| | Before fixes | After |
| --- | --- | --- |
| `color-contrast` | 109 nodes across `/process`, `/heritage`, `/heritage/colours`, `/types/*`, `/care` | 0 |
| `aria-required-children` / `aria-required-parent` | 82 nodes on `/process` (stage and colour rails used `tablist` incorrectly) | 0 |
| `scrollable-region-focusable` | 3 table wrappers | 0 |

`/process` was also checked at 13 scroll positions in both themes, because its ink flips with the dye.

Fixes: small text moved from `text-primary/70`, `text-muted-foreground/70–80` to the full token; large numerals `/60` to `/70`; the Heritage pink swatch title is bold 20px (WCAG large text); the rails became labelled groups with `aria-current="step"`; table wrappers are focusable labelled regions; the process caption follows the theme rather than the dye ink (see CLAUDE.md).

One reported item was an artefact: a footer link with its top 29px scrolled under the viewport edge, reported as `target-size` while sampling mid-scroll. Nothing covered it.

## Not done / not possible here

- A screen-reader pass (NVDA or VoiceOver) cannot be run by an automated session.
- `docs/site-documentation.html` and its PDF describe a design that predates the welcome film and quick tour removals; they were already stale and are not regenerated here.

## Final verification (isolated scratch Postgres, `next start` on its own port)

No Lighthouse baseline from before Phase 5 exists in the repository or its history, so no
before/after comparison is made. Medians of five sequential mobile runs (simulated
throttling, one browser at a time):

| Route | Perf | LCP | CLS | TBT | a11y / SEO / BP |
| --- | --- | --- | --- | --- | --- |
| `/` | 89 | 2.65 s | 0.003 | 292 ms | 100 / 100 / 100 |
| `/heritage` | 92 | 2.12 s | 0.000 | 315 ms | 100 / 100 / 100 |
| `/shop/sarees` | 91 | 2.84 s | 0.006 | 360 ms | 100 / 100 / 100 |
| product page | 86 | 2.53 s | 0.000 | 483 ms | 100 / 100 / 100 |
| `/types/sarees` | 77 | 2.23 s | 0.004 | 841 ms | 100 / 100 / 100 |

INP is not measurable in lab mode; TBT is the proxy. Scores swung 10 to 20 points between
identical runs. The type page is the weakest (long editorial page, Style and Layout cost);
a `content-visibility` experiment did not give a repeatable gain and was reverted.

Browser workflows run against the scratch database: browse and filter, cart, checkout
(validation, form retention, replay), account and address book, export, guarded deletion,
cancellation returning stock, admin authorisation (anonymous and customer refused with no
data), product create, validate, photograph upload, publish, edit and archive, newsletter
and signed unsubscribe, delivery, return, receive, manual refund and over-refund refusal,
contact, commission and review retention, and keyboard order through checkout.

Final results: `tsc` and `eslint` clean; 575 unit tests; 316 integration tests;
`audit:contrast` and `audit:ink` pass; production build succeeds; `smoke` 21/21;
`audit:layout` clean at six widths for public and signed-in routes; axe-core reports no
violations over 104 renders (light and dark, 390 and 1280 px, signed in).
