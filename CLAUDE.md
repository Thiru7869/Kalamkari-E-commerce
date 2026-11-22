# Working on this codebase

Conventions and invariants that are not obvious from reading a single file, and
that have each cost something to learn. Read this before changing anything in
`src/lib`, `src/app/actions` or `src/content`.

For what the project *is*, see `README.md`.

---

## Money

**Money is integer paise. Everywhere. Without exception.**

- Database columns, function arguments, return values, comparisons, sums.
- It becomes text exactly once, in `formatPrice` (`src/lib/utils.ts`).
- Nothing else divides by 100. If you find yourself writing `/ 100` outside that
  function, you are about to introduce a rounding bug in somebody's total.
- Commission budgets are entered in rupees on the form and multiplied to paise
  in the action, which is the only conversion in the other direction.

Cart arithmetic lives in `src/lib/totals.ts`, deliberately free of the auth
stack so it can be unit-tested. `src/lib/cart.ts` re-exports it.

## Server actions

**A `'use server'` file may only export async functions.**

Exporting a plain object or constant from one is a runtime error —

```
A "use server" file can only export async functions, found object.
```

— and it does not break only that export. It takes down **every action in the
module graph**. Add to cart, checkout, contact, commission and reviews were all
dead once, while `tsc`, `eslint` and `next build` all reported success.

Non-function values live in `src/lib/form-state.ts`. Types are fine to export
from an action file; they are erased at compile time. Values are not.

## Admin routes

**`requireAdmin()` is the first statement of every admin page, not just the
layout.**

Next renders a layout and its page concurrently. A `redirect()` in the layout
does bounce the browser, but the page component has already run its queries by
then, and the results are serialised into the flight payload of the very
response that carries the redirect. An anonymous `curl /admin` once read the
dashboard figures straight out of the HTML.

`requireAdmin()` (`src/lib/require-admin.ts`) must be awaited before any query
runs. If it does not return, nothing is fetched, so there is nothing to leak.
The layout guard stays for navigation.

The same shape of bug is worth checking anywhere a layout guards data a page
fetches.

## Cookies

**Cookies may only be mutated inside a Server Action or a Route Handler.**

Calling `cookies().set()` or `.delete()` during a Server Component render
throws. This is easy to reach by accident: the site header renders a cart badge
on every page, so anything the cart read path touches runs during render.

Hence the split in `src/lib/cart.ts`:

| Function | May write? | Called from |
| --- | --- | --- |
| `resolveCart()` | No | Anywhere, including render |
| `resolveCartForWrite()` | Yes | Server actions only |
| `mergeGuestCart()` | Yes | The Auth.js `signIn` event |
| `readRecentlyViewed()` | No | Anywhere, including render |
| `recordRecentlyViewed()` | Yes | Server actions only |

`src/lib/recently-viewed.ts` follows the same split for the same reason. The
rail is rendered on the shop (`/`, `/shop/<category>`) and every product page, so the read path must
never write; the write happens in `recordProductView` (`src/app/actions/`),
called from an effect after paint.

**"Recently viewed" is per-visitor and `viewCount` is not.** `viewCount` is one
integer on the row counting how many times *anybody* opened a piece — it cannot
express whose history it is, so a rail built on it would show every visitor the
same six pieces under a heading that says otherwise. History lives in the
`svl_seen` cookie. `viewCount` is incremented alongside it and is now a real
popularity figure rather than a column nothing writes to.

## Stock and pricing

- Prices and stock are read **from the database inside the checkout
  transaction**, never from the request body.
- Stock decrements through a **conditional `updateMany`**, so the database
  decides who won. On a one-of-one catalogue this is the difference between
  selling a piece once and selling it twice.
- Cancelling — by the customer or by an admin — **returns stock to the
  catalogue**. Failing to do this permanently destroys a saleable piece.
- Orders **snapshot** the shipping address and every line item. A customer who
  moves house or a piece that is later archived must not rewrite history.

## Product admin and photographs

Pieces are created and edited at `/admin/products/new` and
`/admin/products/<id>/edit`. The rules that are not obvious from one file:

- **Photographs are Postgres bytes** (`ProductImage`), served by the public
  `/media/product/<id>` route with a one-day `must-revalidate` cache and an ETag (a removed
  photograph must stop being served, so not `immutable`), answered 304
  without reading the blob. `Product.images` (newline text) remains the one list
  every public page reads, and may mix legacy `/images/...` paths with
  `/media/product/<id>` URLs. Every mutation of that list and of the rows
  happens under a `SELECT … FOR UPDATE` lock on the product row
  (`product-images-db.ts`); without it two uploads racing each other lose one.
- **Sniff the bytes, never trust the name or MIME type.** `sniffImage` accepts
  JPEG, PNG and WebP by magic number and parses the dimensions itself. SVG,
  GIF and HTML are refused: an SVG served from the site's origin is a script.
  The limits live in `PRODUCT_IMAGE_LIMITS`; 4 MB is under Vercel's 4.5 MB body
  cap, which is why uploads go one file per request through a route handler.
- **`next/image` needs `images.localPatterns`** in `next.config.mjs` for
  `/media/product/**`. Without it the optimiser refuses the URL and every
  database-stored photograph renders as a broken image on the product page.
- **Every admin write calls `checkAdminWrite()`** (`admin-guard.ts`): a role
  check plus the `adminWrite` rate limit. `requireAdmin()` guards pages; an
  action is reachable without its page, so it needs its own check.
- **Stock on the edit form is guarded by `expectedStock`.** The form carries the
  value it was opened with. If the stock field was not changed the column is not
  written at all, so saving a description cannot put a piece that sold meanwhile
  back on sale. If it was changed, a conditional `updateMany` applies it and a
  mismatch rolls the whole save back with a message.
- **A piece cannot go live without a photograph**, in the form and in
  `setProductStatus` alike. New pieces are created as drafts.
- **Archive, never delete.** Carts, wishlists, reviews and orders reference a
  piece. The slug is fixed at creation so shared links and the sitemap do not
  break. A photograph that any `OrderItem.image` snapshot recorded cannot be
  removed.
- **A dye line must start with one of the eight dye names**; anything else is a
  field error, never silently dropped. `naturalDyes` and `ProductDye` are written
  from the same lines in one transaction (see the database section).
- **The edit form submits through `startTransition`, not `action={…}`.** React 19
  resets an uncontrolled form once its action finishes, which emptied every
  field the admin had typed the moment a validation error came back. It was found
  in a browser; `tsc`, tests and the build all passed.
- Admin lists (orders, customers, products) paginate 25 at a time from the URL
  (`admin-list.ts`), search with `mode: 'insensitive'`, tie-break on `id`, and
  redirect an out-of-range page. The customer pages are read-only and select
  only the columns they show.

## Payments

Both the browser callback and the Razorpay webhook confirm through
`confirmOrderPaid()` in `src/lib/order-payment.ts`. It claims the order with a
conditional update, so whichever arrives first wins and the other is a no-op.
Only the winner sends the receipt. Webhook delivery is at-least-once; anything
added there must be idempotent.

The webhook verifies the **raw request body** before parsing it. Re-serialising
a parsed object produces different bytes and a signature that never matches.

## Refunds and returns

Both live in services (`src/lib/refunds.ts`, `src/lib/return-service.ts`); the
admin actions in `src/app/actions/admin-refunds.ts` are thin. The pure arithmetic
and tables are in `refund-math.ts` and `returns.ts` so the admin UI and the
server read the same rules.

- **`REFUNDED` means money moved.** It is derived (`paymentStatusAfterRefund`)
  only after a `Refund` row becomes `PROCESSED` (Razorpay confirmed) or `MANUAL`
  (an admin recorded a payment with its reference). Asking for a refund writes a
  `PENDING` row and changes nothing on the order. A test pins the three files
  that may mention the literal.
- **Over-refunding is stopped under a row lock.** Amount check and insert happen
  in one transaction holding `SELECT … FOR UPDATE` on the order; pending refunds
  count as already taken. Two clicks cannot both pass.
- **Never call Razorpay inside a transaction, and never treat a timeout as a
  failure.** An unclear outcome (network error, 5xx) leaves the row `PENDING`
  with the amount held; only a definite 4xx marks it `FAILED`. The `Refund` row
  id is the idempotency key and is also in the refund's `notes`, which is how the
  webhook finds a row whose own call never returned.
- **Every outcome is a conditional claim** (`updateMany … status: 'PENDING'`), so
  the customer's "refund sent" email goes out once however often the webhook
  repeats. A refund made by hand in the Razorpay dashboard is recorded from its
  webhook so the order stops saying money is owed.
- **A refund amount typed in rupees becomes paise in one place**,
  `refundRupeesToPaise`, by parsing the digits as text. Deductions (return
  postage, wear) are whatever the admin types; the code hard-codes none.
- **One open return per order** is a partial unique index
  (`ReturnRequest_one_open_per_order`), not a read-then-insert check. The window
  is measured from `deliveredAt` and read from `site.shipping.returnWindowDays`;
  the shipping page prints the same number. Receiving a piece back puts it on
  sale only if the admin ticks it, and only once, on the winning claim.
- **Checkout replays resolve to the original order.** The form mints a token;
  `placeOrder` re-checks it before every answer that could be wrong *because* the
  first submission won (empty bag, piece taken), not only at the start. Orders
  carry it as a unique `idempotencyKey`.
- **`site.checkout.codMaxTotal` is unset on purpose.** It is the store's number
  to choose; the server enforces it, the form only hides the option.


## Email

`src/lib/mail/` — one transport, reusing the SMTP configuration Auth.js already
uses for magic links.

- **Nothing is delivered outside the live production deployment.** Delivery
  needs `NODE_ENV=production` *and*, on Vercel, `VERCEL_ENV=production`
  (`mailDeliveryAllowed()` in `src/lib/env.ts`). A Vercel preview also runs with
  `NODE_ENV=production`, so the old single condition would have let a branch
  deployment email real customers. Every other message is printed to the console
  instead. Do not add an escape hatch for this.
- **Sending never throws.** Functions return a result. An order that succeeded
  must not report failure because a mail host was slow.
- Store-side notifications go to `STORE_NOTIFICATION_EMAIL`, falling back to
  `site.contact.email`. With neither set they are previewed, never dropped
  silently.

## Privacy, deletion and security headers

- **Deleting an account retains orders.** `deleteAccount()` (`src/lib/account-data.ts`)
  runs in one transaction holding `SELECT … FOR UPDATE` on the user row. It nulls
  `Order.userId`/`addressId` and `CommissionRequest.userId` explicitly (no `onDelete`
  does it), deletes reviews and decrements the product rating aggregates, removes the
  newsletter row, and lets the cascades take sessions, accounts, addresses, cart and
  wishlist. Order snapshots are untouched. Open orders and open returns block it;
  admins cannot self-delete. The user id comes from the session, never the form.
- **The delete form submits through `startTransition`**, like the admin edit form, so a
  mismatched email does not empty the field it was typed in. Found in a browser, not by `tsc`.
- **Export is session-scoped.** `/account/export` takes no input, is rate limited,
  and answers `private, no-store` as an attachment.
- **Unsubscribe is a signed link, and a GET never mutates.** `unsubscribe-token.ts`
  signs the address under its own HMAC context (`svl.unsubscribe.v1`, so an order-access
  token cannot be replayed as one). The page shows a button; the action is idempotent and
  answers identically whether or not the address was subscribed. The admin CSV export puts
  a personal link in every row and prefixes cells that start `= + - @` (`csv.ts`).
- **`site.business` is empty on purpose.** Legal name, registered address, GSTIN and
  grievance officer render only through `businessDetails()` / `grievanceDetails()`.
  Never fill them with a plausible value; the store supplies them.
- **CSP is report-only until the store explicitly approves enforcing it.** No `unsafe-eval`,
  reports go to `/api/csp-report` (8 kB cap, rate limited, origin and path only, never
  echoed). No nonce, no enforcement. Enforcing is a separate, reviewed change that needs a
  clean test-mode Razorpay checkout first (`docs/LAUNCH-CHECKLIST.md`). HSTS is sent only when
  `VERCEL_ENV === 'production'`, evaluated at build, with no `includeSubDomains` or
  `preload` while the domain is not final.
- **Google sign-in is refused unless the address is verified** (`signIn` callback), because
  `allowDangerousEmailAccountLinking` would otherwise let an unverified Google address
  take over a password-less account. Magic links expire after 30 minutes.
- **Guest tracking no longer puts the email in a URL.** `lookupOrder` takes the pair by POST,
  grants the signed `svl_orders` cookie and redirects to `?number=` only. The legacy
  `?number&email` GET still works for old emails and still carries the address in the URL.
- **Every action and route handler is limited or on a written exception list.**
  `rate-limit-coverage.test.ts` fails a new unlimited one; `admin-guards.test.ts` fails an
  admin page whose first statement is not `requireAdmin()`.
- **Analytics are off unless `NEXT_PUBLIC_ANALYTICS=1`.** `@vercel/analytics` is imported
  dynamically after idle, skipped for DNT/GPC, and sent the URL without query or hash.

## Content

**All narrative copy lives in `src/content/`**, not in components:

- `site.ts` — business identity, navigation, the announcement, the search
  placeholder, the footer's three link groups. One source of truth.
- `process.ts` — the 23 steps in six phases, the dye index, the seven-tone wash
  behind /process, and the eight colour stories.
- `family.ts` — the five family members and the three story chapters.

  It used to carry `heritageNumbers` too, six counted figures rendered on the
  home page by `heritage-numbers.tsx`. Both were deleted when *Best Works*
  replaced that section: every figure they carried is still stated on the page
  it linked to, so nothing was lost, and a content list with no consumer is a
  thing that goes stale silently.

  **The rule they existed under still applies to anything numeric here.** A
  number looks like evidence whether or not it is one, so a figure may only be
  printed if it is stated elsewhere on the site or derived from a list in
  `src/content`, and it must carry the page where it is defended. No "since
  1952", no units sold. Where a count exists in code — the step count is
  `totalSteps` — import it rather than writing it down twice.
- `best-works.ts` — the six grounds the Best Works rail on `/collections/premium` is mounted on, each
  sampled off a dye ramp and each stating its own `ink`. `npm run audit:ink`
  checks them against the same contrast ladder as the flooded dye colours; a
  ground that cannot carry text fails the check rather than shipping.
- `catalogue.ts` — the editorial layer over the shop: the type and collection
  pages, and the commission-first note on the narrative motifs.
- `commission.ts` — the guided questions, the attachment limits, the timeline.
- `faq.ts` — every question the store answers, and the only place those answers
  live. It absorbed the twelve answers the chat assistant used to hold; they read
  figures (shipping days, the free-shipping threshold, the step count) from
  `site` and `process` rather than retyping them. `chrome.test.ts` pins that.

### The workshop outranks the literature

`colourStories` in `process.ts` is **the family's own account**, and where a
published description of Srikalahasti Kalamkari disagrees with it, this site
follows the workshop. Two entries are deliberately not what a dye manual says:

- **Pink** is prepared as its own colour from *seval podi* worked with roots
  kept for it — not madder struck over a thinner alum layer.
- **Brown** is processed down to crystals that keep and are brought back with
  water — not catechu bark boiled on the day.
- **Green** has *four* traditional routes (yellow with kasim, yellow under
  blue, blue under yellow, hibiscus), not one. The order is the recipe, and the
  routes give different shades.

These were corrected by the store on 2026-08-12. `naturalDyes`, the `Dye` seed
`source` strings and the eight-stage summary in `saree-stages.tsx` were all
brought into line at the same time — if you change one, change all four, or the
product page, the shop filter and the shop page will describe the same pot
differently.

`openPalette` is deliberately **not** a member of `colourStories`. That array
mirrors the closed `Dye` set the shop filters on; an open-ended ninth entry
with no single hex would corrupt both.

### Questions the family has not answered yet

`src/content/faq.ts` holds every question, including four about the household's
own motives and arrangements that nothing in this repository answers. They
carry `draft: true`, have no `answer`, and **render nowhere** — `publishedFaqs`
filters them out once so no surface has to remember to.

A FAQ is the page where an invented answer is least likely to be noticed and
most likely to be believed. To publish one, delete `draft: true` and write the
answer; `resolveFaq` throws on an entry that is neither answered nor drafted,
so a half-finished one cannot render blank.

### The editorial rule

`family.ts` states only what is known publicly or was given by the store, and
stays with the craft where the record is silent. **No invented biography, no
fabricated quotes.** The one quoted line is on the record. Keep it that way.

The same discipline applies site-wide. This site makes a specific factual claim
on every page — that the work is drawn freehand with natural dyes, and is not
the block- or screen-printed cloth the word "Kalamkari" usually now refers to.
The 23 steps describe real operations with real materials in the right order,
and `/journal` includes a guide to telling hand-painted work from a print.

**Do not describe a feature the site does not have.** A design editor was once
promised in four places, including a chat assistant's knowledge base, and never
existed. If a feature is not built, the copy does not mention it.

### Contact details

`site.contact` fields are empty until the store supplies real ones, and are read
through `contactEmail()`, `contactPhone()` and `whatsappHref()`. An unpublished
channel renders as nothing. Never render a bare `mailto:` or `tel:` from these
without the guard — a dead contact link is worse than an absent one, because
somebody writes to it and believes they have reached the store.

## Environment, seeding and operations

**Production safeguards key on `VERCEL_ENV`, never `NODE_ENV`.**
`NODE_ENV` is `production` for every `next build` and `next start`, including a
Vercel preview and the CI job, which builds with throwaway values. A rule keyed
on it would fail both. `productionEnvProblems()` in `src/lib/env-production.ts` returns the
problems (a weak `AUTH_SECRET`, a missing or localhost `NEXT_PUBLIC_SITE_URL`, a
local or missing database URL, a half-configured Razorpay or SMTP block) and is
empty everywhere except `VERCEL_ENV=production`. It runs in two places:
`scripts/check-env.ts` (first step of `npm run build`, so the deploy fails) and
`register()` in `src/instrumentation.ts` (so a server that slipped through does
not serve). Messages name the variable and never print a value. `NEXTAUTH_URL`
is deliberately not required: Auth.js runs with `trustHost: true`.

`env-production.ts` is separate from `env.ts` on purpose: the edge middleware
imports `env.ts` through the rate limiter, so anything added there ships in the
middleware bundle. For the same reason `instrumentation.ts` is a thin shell that
reaches `instrumentation-node.ts` only behind a positive
`NEXT_RUNTIME === 'nodejs'` check; with the logic inline, Next bundled it for the
edge runtime too and the middleware grew by about 2.8 kB.

**There are three seeds, and only one is for a real database.**

| Script | Writes | Safe on production |
| --- | --- | --- |
| `db:seed:reference` | categories, fabrics, motifs, dyes, journal, the admin | Yes: additive, idempotent, never edits or deletes a row, **no products**, requires a real `SEED_ADMIN_EMAIL` |
| `db:seed:sample` | the 43 demonstration pieces with placeholder images | No |
| `db:seed` | wipes orders, products, carts and reviews, then everything above | **Never**: refuses any non-local host |

Data lives in `prisma/seed-data.ts`, the writes in `prisma/seed-lib.ts`. The
reference seed creates a row only if its slug is missing, so a motif story or
category description edited on a live site is never overwritten. The unknown-dye
`throw` in `seedSampleProducts` is load-bearing; see the colour note below.

**Log through `src/lib/log.ts`, not `console`.** One JSON line per event, with
`level` and an `event` name such as `webhook.signature_invalid`; alerts search
for those. Fields whose name looks sensitive, and email addresses, secrets and
connection-string passwords inside any string (including error messages), are
redacted by the logger, and an error's stack is reduced to its frames because
its first line repeats the message. That is a net, not permission: never pass an
email address, phone, postal address, name, token or request body. Order numbers
and internal ids are fine. The only `console.*` calls left in the application
are deliberate previews (sign-in links and mail in development) and the
development branch of `report-client-error.ts`.

**Unexpected errors go through `reportError()` (`src/lib/report-error.ts`).**
It is the single place to wire an error-tracking service in, and it is server
side on purpose: the two error boundaries post to `/api/client-error` (public,
4 kB cap, schema-checked, rate-limited, never echoes) instead of loading an SDK,
so nothing is added to the browser bundle. `onRequestError` in
`src/instrumentation.ts` reports server errors with the path only; a query string
can carry an email address.

`GET /api/health` is the uptime probe: `200 {"ok":true}` after a `SELECT 1`,
`503 {"ok":false}` otherwise, no detail, never cached.

**Do not mock a rejecting `vi.fn()` in a test of code that catches the error.**
Vitest tracks a spy's rejection and fails the test for it. Use a plain function
that throws, as `src/app/api/health/route.test.ts` does.

## The database

**PostgreSQL, everywhere, including local development.** Not a preference: the
deploy target is serverless, where the filesystem is read-only and discarded
between invocations, so a SQLite file has nowhere to live. Running SQLite in
production is what put the error boundary on every page of the first
deployment.

- The schema avoids provider-specific features on purpose: no native enums, no
  arrays, no JSON columns. Lists are newline-delimited text read through
  `src/lib/serialize.ts`. That is what kept the SQLite → PostgreSQL move down
  to the provider line, a regenerated migration and one query option.
- Schema changes go through **migrations** (`npm run db:migrate`), not
  `db push`. `db:push` remains for quick local spikes only.
- **Colour is a relation, not a substring.** `Product.naturalDyes` is the
  human sentence shown on the product page; `Dye` + `ProductDye` is the
  filterable index over it. Both are written from the same array in
  `prisma/seed.ts`, and an unrecognised dye phrase throws during the seed —
  matching `contains` against the newline text instead works until the first
  piece is described as "Madder red, thinned" and silently stops appearing
  under its own colour. The eight pots are a closed set and match the swatches
  in `two-crafts.tsx`.
- `buildWhere` (`src/lib/queries.ts`) states `mode: 'insensitive'` on every
  `contains` clause. Do not remove it: Postgres' `LIKE` is case-sensitive, and
  without it a search for "ramayana" returns nothing while rendering a
  perfectly good "nothing found". No build step can catch that — the query is
  valid, it just has no rows. This is the reason development runs on Postgres
  too.
- **Two URLs.** `DATABASE_URL` is the *pooled* endpoint and carries every
  query; `DIRECT_DATABASE_URL` is *unpooled* and is used by `prisma migrate`
  alone, because migrations hold an advisory lock that a transaction pooler
  cannot. Mixing them up fails in opposite directions: connection exhaustion
  one way, a hanging migration the other.
- Prisma CLI configuration lives in `prisma.config.ts`, not the `prisma` key in
  `package.json`. That file has to load `.env` itself — the CLI stops doing it
  the moment a config file exists.

## Per-request caching

Anything read more than once in a single render is wrapped in `React.cache`:
`resolveCart`, `getCart`, `getCartCount`, `getWishlistIds`, `getProductBySlug`,
`getCategoryBySlug`, `getBlogPost`, `getReviewEligibility`.
Prisma calls are not deduplicated the way `fetch` is. `generateMetadata` and the
page body both run, so an uncached query on a product page costs two.

## Layout

**There is no `overflow-x: hidden` on `body`, and none should be added.**

There was one, and it was hiding a bug rather than preventing one. The header
wordmark's second line — "Fine Kalamkari Arts · Srikalahasti", 9px but tracked
to 0.2em — is **222px wide**, which fixed the wordmark block at 256px. On a
`shrink-0` flex item that meant the search and cart buttons sat 103px past the
right edge of every page on the site, at every width below about 500px. The
rule meant nobody could scroll to see it, so it read as a cramped header rather
than a broken one.

The rule also costs something: `overflow` on the body makes it a scroll
container, which breaks `position: sticky` on its descendants and changes what
`scrollIntoView` does.

So horizontal scroll is treated as a bug with a location. To find it:

```js
document.documentElement.scrollWidth - document.documentElement.clientWidth
```

Two shapes account for most of it, and both were live here:

- **`min-width: auto`.** A flex item will not shrink below its content unless
  told to. `min-w-0` on the item, not `shrink-0` — `shrink-0` is what caused
  this.
- **Intrinsic widths that ignore `min-w-0`.** An `<input>` carries a default
  `size="20"` — about 223px — and that width still counts toward the *flex
  container's* min-content even when the input itself is `min-w-0 flex-1`. The
  newsletter row sized the whole footer column this way. `size={1}` removes the
  floor; `flex-1` still grows it.

Sections that genuinely need to clip a bleeding decoration carry
`overflow-hidden` themselves, where the intent is local and visible.

**A section that clips is a section that can hide a layout bug.** The hero
carried `overflow-hidden` for its 3D canvas, and behind it the banner's six
tick labels — `flex-1` with `min-width: auto`, each holding a `truncate`
(therefore `nowrap`) label — held a combined min-content of 456px against a
350px column. The document measured clean and nothing scrolled sideways. What
actually happened was that 86px of the headline and body copy were clipped, so
every line of the hero paragraph lost its last few letters, and two of the six
ticks were laid out past the right edge where nobody could reach them.

So there are two failures to look for, not one, and

```bash
npm run audit:layout          # dev server or `npm start` must be running
```

checks every important route at 320/375/390/430/768/1024px for **five** failures:
documents that scroll sideways, elements that clip their own text, visible
elements hanging past the viewport edge, pages that rendered no `<h1>` at
all, and tap targets under 24px (WCAG 2.2 AA 2.5.8 — links inside a sentence and
stretched card links are exempt; 36px chips are a decision, a 15px footer link
is a bug). The last one is not a layout rule — it is how the script knows a route
still renders its page. An unknown product slug answers **200** and paints the
error boundary, which measures perfectly clean; without the heading check a
stale route in the list would report `ok` forever while covering nothing. It excludes `sr-only` (a 1×1 box
hiding a sentence is the point) and anything with `text-overflow: ellipsis`
(clipping *with* a mark is a decision; clipping silently is the bug). It exits
non-zero, so it can gate a build.

**`position: fixed` overflow does not move `scrollWidth`.** A fixed box cannot
widen the scroll area — it simply sits off-screen, unreadable, with no
scrollbar to reveal it. A quick-tour card (since removed from the site) hung 163px off the right edge of a
390px phone while `documentElement.scrollWidth - clientWidth` read a clean 0.
So the audit scans for edge-crossing elements *unconditionally*, not only when
the document already overflows.

**Anything that can cover the viewport must be measured on the viewport.** The
audit measures every route as rendered. The preloader, welcome overlay and
tour were removed; if an interruption is ever added back it needs its own
audit stage, because the one that shipped a bug (a tour card) did so while the
audit suppressed it.

## Transform is one property, not several

**An element positioned by `transform` may not also be animated by
`transform`.**

The (since removed) quick-tour card centred itself with `left-1/2 -translate-x-1/2` and also
carried `animate-rise-in`, whose keyframes end on `transform: translateY(0)`.
That is not composited with the centring translate — it *replaces* it, and
`animation-fill-mode: forwards` makes the replacement stick. The card settled
at exactly `left: 50%` and ran off the right edge of every phone, with every
line of its own copy clipped. Desktop never showed it, because from `md` the
card is anchored to `right` and never used the translate.

Centre out-of-flow boxes with `inset-x-0` + `mx-auto` + a width instead
(CSS 2.1 §10.3.7 splits the leftover space between two auto margins). That
leaves `transform` free for the animation to own. The same trap applies to
`-translate-y-1/2` on vertically centred absolute elements.

## `cn()` and the custom font sizes

**Every custom key in `theme.extend.fontSize` must also be listed in
`extendTailwindMerge` in `src/lib/utils.ts`.**

tailwind-merge resolves conflicts by class *group*, and `text-*` is two groups
sharing a prefix: `font-size` and `text-color`. It tells them apart from a list
of known size keys — the stock Tailwind scale, which has never heard of
`display-xl`. So `cn('text-display-xl', 'text-cotton-50')` filed the size as a
colour, found a conflict, and returned only `text-cotton-50`.

It fails silently and only through `cn()`. A plain
`className="text-display-xl text-cotton-50"` string is never merged and renders
correctly, which is why it survived: it appears only where a component merges a
caller's classes. The symptom is a heading quietly inheriting 16px — the home
page `h1` and the `two-crafts` `h2` were both rendering *smaller than the body
copy underneath them*. `src/lib/utils.test.ts` pins every key.

## Accessibility

Built to WCAG 2.2 AA rather than retrofitted. The non-obvious parts:

- **Never stream text into an `aria-live` region.** Announce a completed
  message once, from a dedicated `sr-only` region (the process page does this for
  stage changes). Streaming into a live region makes a screen reader announce
  every few tokens.
- Focus rings are never removed. `maximum-scale=5` — pinch-zoom is never
  disabled.
- Every interactive target is at least 44×44 px.
- Under `prefers-reduced-motion`, decorative motion stops but scroll-driven
  **content** still resolves to its final state. A user who asks for less motion
  must not lose information.
- Media queries are subscribed, not sampled (`useMediaQuery`). A preference read
  once on mount is wrong as soon as the visitor changes it.

## Forms that must keep what was typed

**A form with free text, an address or anything costly to retype does not use
`<form action={formAction}>`.**

React 19 resets an uncontrolled form once its action finishes, validation errors
included. The checkout lost the whole address when one phone number was wrong, and
the same was true of contact, commission, reviews, profile, tracking, cancel/return
and the address book. `tsc`, `eslint`, the unit tests and `next build` all passed;
it was found in a browser.

The shape is `useRetainedSubmit` (`src/components/forms/use-retained-submit.ts`):

```tsx
const [state, formAction, pending] = useActionState(action, initial);
const submit = useRetainedSubmit(formAction);
<form method="post" onSubmit={submit}> … <SubmitButton pending={pending} />
```

- The handler calls `preventDefault`, reads `new FormData(event.currentTarget)` and runs
  the action inside `startTransition`. Nothing resets, because no form action ran.
- **Pending comes from the third value of `useActionState`.** `useFormStatus` only works
  under `action=`, so a submit button inside an `onSubmit` form takes a `pending` prop.
- **`method="post"` is mandatory** on such a form. Without it a submit before hydration
  falls back to a GET and puts every field in the URL, which is how an email address
  would end up in a log.
- A form whose key depends on `state` must not remount on an *error*; the address book
  once did, which cleared it for the same reason by another route.
- Only single-field forms whose success view replaces them (newsletter, unsubscribe) may
  keep `action=`. `src/components/forms/retained-submit.test.ts` fails any other, and any
  `onSubmit` form missing `method="post"` (a `role="search"` form is a GET by design).

## Smooth scrolling and any future 3D

**No 3D scene is mounted and `three` is not a dependency.** The hero scene was
removed and the packages were dropped. If a scene is reintroduced, add the
packages back and follow these rules:

- three.js is code-split behind `next/dynamic` and requested only after client
  capability detection resolves. It must never delay LCP.
- **No information exists only inside a canvas.** Every scene has a meaningful
  static fallback.
- Canvases are `aria-hidden`; phase changes are announced through a separate
  live region.
- Scroll progress is written into refs, not React state, so scrolling never
  triggers a re-render.
- Lenis and GSAP share **one** rAF loop (GSAP's ticker drives Lenis). Lenis is
  not mounted at all under reduced motion, and touch scrolling is left native.

## The shop is the home page

`/` renders the shop: `ShopView` (`src/components/shop/shop-view.tsx`), shared
with `/shop/<category>`. `/shop` itself is a permanent (308) redirect to `/` in
`next.config.mjs`, and Next carries the query string across, so old
`/shop?motif=…` links still work. Internal links point at `/` directly.

- **The grid lists only what can be bought.** `ShopView` always passes
  `inStockOnly: true`. Sold pieces live at `/archive` (`getSoldProducts`), keep
  their product pages, and are never in the grid beside available work.
- **"Similar" never recommends a sold piece.** `getRelatedProducts` filters on
  stock. `src/lib/shop-visibility.int.test.ts` pins both rules.
- **Best works** is on `/collections/premium`; the shop header links to it.
- **The grid is for buying.** There are no story cards inside it; the two bands
  below it read `heritageModules`. Nothing is written in the component, so it
  cannot say what the destination page does not.
- **Motif pages** (`/heritage/motifs/<slug>`) read the motif's own `story` and the
  `ProductMotif` relation: available pieces as cards, sold ones only counted
  with a link to the archive. The motif list, the product page and the motif
  page all show the same `story` column, so they cannot disagree.
- **The header** is `src/content/nav.ts` (it lives outside `site.ts` because it
  reads `heritageModules`, which reads `site` — one file would be an import
  cycle).

## Chrome that was removed, and must not come back casually

The chat assistant ("Lakshmi"), the typewriter search placeholder, the marquee,
the grid story cards, the back-to-top button, the Explore menu and the footer's
giant wordmark were removed in Phase 5. Each was decoration or a second way to
reach something the page already offered, and the assistant was a generative
feature the store did not need to run. `@anthropic-ai/sdk`, `ANTHROPIC_API_KEY`
and the `assistant` rate limit went with it. If one is proposed again, the
question is what it does that the page does not.

What remains, and why:

- **The announcement bar** is one static line (`announcement` in `site.ts`):
  the free-shipping threshold and the delivery window, "from dispatch" because
  that is what `/shipping` says. It says nothing about the craft.
- **The floating WhatsApp button** shows only on `/journal`, `/contact` and
  `/custom`, where a visitor is reading or about to write. Everywhere else the
  mobile tab bar is enough and a fixed button covers content.
- **Collections** is a child of the Shop menu, not a fifth door. The header has
  four: Shop, Heritage, Our Story, Commission.

## Presentation rules that cost something to learn

- **Small text uses the full token.** `text-primary/70` and
  `text-muted-foreground/75` fail AA on the cotton ground; axe found 100+
  instances. Opacity is fine for large text (3:1), borders and decoration.
- **A caption over the process wash follows the theme, not the dye's `ink`.**
  The wash is the dye under a 72–78% veil of the page background, so the ground
  is always the theme's own. Choosing ink from the dye put dark text on a dark
  ground in dark mode wherever the tone was pale.
- **A step selector is not a tablist.** `role="tablist"` requires `tab` children
  directly and a panel to control. The stage and colour rails are labelled
  groups of buttons with `aria-current="step"`.
- **A horizontally scrolling table wrapper is `tabIndex={0}`, `role="region"`
  and labelled**, or a keyboard user cannot scroll it.
- **Touch targets:** 44px on coarse pointers (`[@media(pointer:coarse)]:h-11`),
  36px with a mouse, where the chips sit in a dense row. WCAG 2.2 AA asks for 24px;
  `audit:layout` enforces that floor and this is a deliberate step above it.
- **Every heritage page ends in pieces** (`/?dye=`, `/?motif=`, `/types/…`), so
  reading about the craft always leads to something that can be bought.

## Interruptions

**There are none, and one must not be added casually.** The preloader, welcome
overlay and quick tour were removed when the shop became the home page: a
first-time buyer should land on product, not on a film. The announcement bar is
server-rendered and hidden *before paint* by an inline script in the root
layout, not in an effect. Deciding it in an effect either shifts the page down
36px on every first load or flashes the bar at everybody who has closed it.

## Not-found status codes

**There is deliberately no root `src/app/loading.tsx`.** A `loading.tsx` wraps its
segment in a Suspense boundary, the shell is flushed with `200` immediately, and
a later `notFound()` can then only paint the not-found page — a soft 404 that
search engines index. The root one made every dynamic route without its own
loading file answer `200` for a missing record. With it gone, `/heritage/motifs/<bad>`,
`/types/<bad>` and `/collections/<bad>` return a real `404`.

`product/[slug]` and `shop/[[...category]]` lost theirs for the same reason:
`/product/<bad>` and `/shop/<bad>` now return a real `404`. The cost is that
navigating to them shows no skeleton while the server renders, which on this
catalogue is a few hundred milliseconds. Segments that still keep a
`loading.tsx` (`search`, `account`, `wishlist`) cannot `notFound()` on a slug, so
they are unaffected. `npm run smoke` asserts the status of five unknown routes
and four known ones; check with `curl -I` before adding a `loading.tsx` to any
route that can `notFound()`.

## First-load JavaScript

Three things were costing every page main-thread time before it could respond
to a tap, and `src/components/ui/bundle-boundaries.test.ts` fails if they return:

- **`ui/primitives.tsx` is a `'use client'` barrel.** Importing one export from
  it — even `Badge`, which has no state — ships Select, Tabs, Accordion,
  Checkbox and RadioGroup. Site-wide components import `ui/badge` and
  `ui/dialog`, which are separate modules. `primitives` re-exports both so older
  imports keep working, but new site-wide code must not use it.
- **GSAP, ScrollTrigger and Lenis are imported lazily**, only for a fine pointer
  without reduced motion, after idle. Touch scrolling is native, so on a phone
  they did nothing but download. `/process` imports GSAP itself.
- **The toast layer (`sonner`) is a dynamic import** (`providers/lazy-toaster`).

Lighthouse's mobile score is a *simulation* (4x CPU, slow 4G) and swings 10–20
points between identical runs on a busy machine. Compare transferred JS and
main-thread time across several runs, not a single score.

## Type-page catalogue and disclosure lists

- **Type pages paginate on the server.** `/types/<slug>?fabric=<cloth|family:x>&page=N`
  renders eight cards via `getTypeCataloguePage`; the state is parsed by
  `src/lib/type-catalogue.ts`. Do not go back to sending the whole category and
  hiding most of it in the browser: the payload and hydration scale with the
  catalogue. Pages are links, the cloth control is a GET form that works without
  script, and an out-of-range page redirects to the last one.
- **`ui/accordion.tsx` is not Radix.** Radix measured every panel in a layout
  effect during hydration (7 on a type page, 6 on a product page). The
  replacement animates a CSS grid track instead. Don't reintroduce a measuring
  accordion; `ui/checkbox.tsx` is a native input for the same reason.
- **Dialog panels load lazily and return focus themselves** (`useOpener`). A
  panel with no Radix trigger drops focus on `<body>` when it closes unless the
  shell passes `onCloseAutoFocus={restore}`.

## Errors

Use typed errors, not sentinel strings. `SoldOutError` in `src/lib/errors.ts`
replaced a `throw new Error('SOLD_OUT:' + name)` matched by
`message.startsWith(...)` — which would have failed silently, as the wrong kind
of error, the first time a piece was named with a colon in it.

## End-to-end tests

`npm run test:e2e` (`scripts/e2e/`) drives the production build in a real browser. It is a
small harness on the `playwright` library already installed, not `@playwright/test`: a spec
is a plain script that calls `step()` and exits non-zero on a failed step. The runner
creates its **own** PostgreSQL (`embedded-postgres`), migrates and seeds it, starts
`next start` on a free port for each spec (which also resets the in-memory rate limiter),
creates sessions by inserting `Session` rows, and tears everything down.

- It needs `npm run build` first; the build is what is under test.
- **The harness refuses any database that is not `kalamkari_e2e` on a loopback host.** The
  specs delete carts and create and delete users. Never point it at another database.
- Specs assert the database as well as the page: stock, order status, refund rows. A
  green page over a wrong row is the failure this exists to catch.
- Two traps found while writing it, both mistakes in a test and not in the app, and worth
  remembering: a checkout-saved address is **not** flagged default, so "Make default" is
  offered on every card and `.first()` picks the wrong one; and lazy images off-screen have
  `naturalWidth` 0 until scrolled to, so assert only on visible images.
- The browser's Content-Security-Policy messages are appended to `.e2e-output/csp-messages.tsv`.
  That is the evidence for the report-only policy; an empty file across the run is the gate
  for enforcing it, together with a test-mode Razorpay checkout (`docs/LAUNCH-CHECKLIST.md`).
- `.e2e-output/` holds session tokens and screenshots and is git-ignored.

## Before you push

```bash
npm run typecheck
npm run lint
npm test
npm run test:integration # real PostgreSQL, throwaway
npm run audit:contrast   # theme tokens, both themes
npm run audit:ink        # the flooded colours and the Best Works grounds
npm run build            # against a scratch database, never one with real data
npm run test:e2e         # real browser + production server + its own throwaway PostgreSQL
npm start          # one terminal
npm run smoke      # another
npm run audit:layout
```

CI runs exactly this.

**Build against a database you can lose.** `npm run build` runs `prisma migrate deploy`
and prerenders pages from whatever `DATABASE_URL` points at, and `.env` supplies the
development database if nothing else does. Set `DATABASE_URL` and `DIRECT_DATABASE_URL`
explicitly for the build, and for `smoke`, which places an order. The smoke test exists because two real bugs passed
`tsc`, `eslint` and `next build`, and only appeared when the code ran.

`audit:contrast` and `audit:ink` exist for the same reason one layer down: a
palette written in HSL is read by humans, and moving a lightness by four points
takes a heading under AA without anything failing. Both are pure functions over
the content files, so they cost a second and need no server.

They have each already caught a live defect. `audit:contrast` found the gold
token at **3.32:1** on the cotton ground — under AA, on the one colour reserved
for whatever is being pointed at. `audit:ink` found eight tone-on-ground pairs
under AA in the flooded dye section, three of them on pink, where most of that
colour's story was illegible.

**Run `audit:layout` against `npm start`, not `next dev`.** Measured on a dev
server it reports intermittent one-pixel overflows and missing `<h1>`s that do
not reproduce on a build — the first paint is racing a compile. Two dev servers
open at once makes it much worse, because they fight over `.next`.
