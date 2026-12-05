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
rail is rendered on the home page, the shop (`/shop`, `/shop/<category>`) and every product page, so the read path must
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
- **One contact may hold `codMaxOpenOrdersPerContact` open COD orders** (`policy.ts`,
  3 by default), matched on email (a phone is often shared by a household), checked in `placeOrder` after a replay
  check. Cash on delivery takes a one-of-one piece off sale with no money moved.
- **Customer cancellation has one implementation**, `cancelAsCustomer`
  (`src/lib/customer-cancel.ts`), used by the account action and by the guest
  actions in `guest-orders.ts`. A guest proves ownership with the signed
  `svl_orders` grant, never the order number alone, and only orders with no
  `userId` are reachable that way; `openReturn({ userId: null })` means "a guest
  order", not "any order".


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
  clean test-mode Razorpay checkout first (`docs/launch-checklist.md`). HSTS is sent only when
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

## Large screens and shared tokens

- **The design scales by its root size on large displays** (`globals.css`, "Large
  displays"): 112.5% from 1800px wide, 131.25% from 2400px, 175% from 3200px, 200% from 3600px, each also
  asking for height. So sizes are written in `rem`, never fixed `px` (the container is
  `87.5rem`); a script that measures in px reads the root font size. A picture with a fixed
  `sizes` value carries a `(min-width: 1800px)` entry, since `rem` inside `sizes` ignores
  the root.
- **Ornament colours are tokens** (`brass`, `parchment`, `wood` in
  `tailwind.config.ts`); do not write their hex into a class.
- A shared 200ms response for links, buttons, fields and table rows sits in a
  zero-specificity rule, so a component's own transition wins.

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
  pages, and the one-of-one note on the narrative motifs.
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

### The family's voice (the store, 2026-12-01)

The home page speaks as the family ("we"), in short everyday sentences, without
dramatic closing lines. The store paints by hand only, in natural colours only.
**M Muni Reddy has died; M Rajeshwaramma has not.** He carries `late: true` in
`family.ts` (never put "Late" in `name`, which product credits match on), and no
copy may speak of him in the present tense. Her id and URL stay `rajeshwari`.
So far only the home page shows "Late" and uses this voice.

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
local or missing database URL, a half-configured Razorpay block, missing SMTP or
Upstash, a missing `CRON_SECRET` once Razorpay is on, the AI assistant switched on
without a key and daily cap) and is empty everywhere except `VERCEL_ENV=production`.
`productionContentProblems()` likewise refuses an empty `site.business` address or
grievance contact; it never fills them in. It runs in two places:
`scripts/build/check-env.ts` (first step of `npm run build`, so the deploy fails) and
`register()` in `src/instrumentation.ts` (so a server that slipped through does
not serve). Messages name the variable and never print a value. `NEXTAUTH_URL`
is deliberately not required: Auth.js runs with `trustHost: true`.

`env-production.ts` is separate from `env.ts` on purpose: the edge middleware
imports `env.ts` through the rate limiter, so anything added there ships in the
middleware bundle. For the same reason `instrumentation.ts` is a thin shell that
reaches `instrumentation-node.ts` only behind a positive
`NEXT_RUNTIME === 'nodejs'` check; with the logic inline, Next bundled it for the
edge runtime too and the middleware grew by about 2.8 kB.

**Pre-launch mode is on** (`site.prelaunch`, the owner's choice, 2026-11-30): the
URL, mail, Upstash and `site.business` problems above are warnings, so the site can
deploy before those exist. Other checks still fail; a live Razorpay key restores all.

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
With `ERROR_WEBHOOK_URL` (https) set it also posts the already-redacted log line
there, fire and forget, throttled per source; nothing else leaves the server.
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

## Cross-request caching

The home page's hero and shelf reads (`getHeroPieces`, `getShelfViews`) are in
the Next data cache for `HOME_CACHE_SECONDS` under the `catalogue` tag
(`src/lib/catalogue-cache.ts`). `revalidateCatalogue`, checkout and customer
cancellation call `revalidateTag(CATALOGUE_TAG)`. Anything cached this way must
not return `Date` objects (the cache is JSON) and must not read cookies. The
page itself stays dynamic (header session, recently viewed); only the queries
are shared. The sitemap revalidates hourly.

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

- **A row that holds a fixed-size control wraps.** The product card's price row
  (price, the struck price of a piece on sale, rating, the 44px bag button) was one
  line; on a 320px phone a small card is ~135px wide, the button went 49px past the
  edge, and every phone width of `/shop/sarees` scrolled sideways. It is
  `flex-wrap` now.
- **A clipped box may not hold a scaled layer.** A `scale-105` picture inside an
  `overflow-hidden` panel counts as content the panel clips (the family panels
  failed `audit:layout` by 2.5% a side). Decorations are drawn inside the box
  (the "Before you buy" rings fade out at the card's edge) rather than bled out
  and clipped, and a hidden block of text is `hidden`, not merely invisible.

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

## Scroll reveals

**One motion language** (home page): a response to the pointer is `duration-swift
ease-swift` (250ms); something arriving uses `ease-kalam` (about 700ms; a group
inside `RevealMark` follows in turn with `.reveal-item` and `--i`); something
changing size in place uses `ease-glide` (420–600ms). Nothing opens a window on
hover. On a phone the shelf shows four pieces, two across.

`RevealOnScroll` (inline styles) and `RevealMark` (a `data-reveal="armed|in"`
attribute that the "Phase 1 motion" block of `globals.css` animates) share one
IntersectionObserver in `components/motion/reveal-on-scroll.tsx`.

- **Content is visible by default.** Only an element entirely below the screen
  on its first observation is hidden; without JS, above the fold, already
  scrolled past, or under reduced motion, nothing is ever hidden.
- **An observer only reports changes.** An element that jumps from below the
  viewport to above it in one frame (End key, anchor, Back restoring scroll, a
  programmatic scroll under Lenis) never intersects. Before the fix, such sections
  stayed invisible for good. A shared, frame-throttled scroll check now
  reveals anything hidden that has passed above the viewport. Do not remove it.
- Motion classes (`kalam-*`, `cloth-reveal`, `register-rule`, `btn-soak`,
  `colour-develop`) do nothing on their own, so `ProductCard` and `SectionHeader`
  are unchanged on every page that does not opt in.
- `.kalam-stroke` (the tapered SVG under a heading) is not `.kalam-rule` (the
  older full-width hairline used by the shop sub-nav). They once shared a name,
  and the hairline's gradient painted behind every stroke.
- The desktop nav has **one** gliding stroke (`GlidingStroke`) for hover, focus
  and the open menu, plus a static rule under the current page, so the current
  page never relies on colour alone.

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

## The shop is at /shop; / is the home page

**The site is weighted 70 / 20 / 10: shopping, family, craft.** The owner's
rule (2026-11-29). The home page measures roughly that by section height, the
header has two shop doors to one each for the family and the craft, and the
craft is one short band on the home page and one header link with no menu.
Weigh anything new against it: craft copy is brief and leads to pieces.

`/` is the home page (`src/app/page.tsx`, copy in `src/content/home.ts`), in this order (the recently-viewed rail, for a returning visitor only, sits directly under the hero): hero (the best signed work on sale via `getHeroPieces`, falling back to featured; on a phone the headline and shop button come first, then the carousel; it moves to the next piece every 4.5s (`DWELL` in `hero-carousel.tsx`, timed from the last advance, not the index change), the chosen segment filling as it waits, stops for good once the visitor moves it, pauses on keyboard focus, off screen and in a hidden tab, never moves under reduced motion, has a pause button by the counter, and its caption is not a live region while it moves; its proof row is buying terms — shipping, returns, one of one, payment — as small ticked links, never large figures; the slide's caption is its link), "Shop by type" (`shop-by-type.tsx`, five tiles, each wholly the link, with live counts from one cached grouped read, and under them "Or by price": the shared price bands with live counts from `readBandCounts`, a band with nothing on sale left out), "On the shelf now" (`shelf-showcase.tsx`: nine pieces a view — a large frame showing the piece pointed at or focused in the grid (it does not move on its own), sticky on a window too short for it — beside a 3 × 3 grid of 4:3 pictures — never sized from the window again: to fit one screen they became unrecognisable strips; a plain click on a grid piece, a mouse resting on one for 1.5 s (`REST_OPEN`; any movement restarts the wait, never touch or keyboard — the owner's choice, 2026-12-02), or "View" on the large frame, opens a quick view (`quick-view.tsx`, loaded on first open) with one square photograph and the four as small squares under it (the square's side comes from the window's height so both always fit), the recorded facts and the terms from `site.shipping`, and "View full details" to the product page; a modified click still opens the link; focus returns to the opener; a tag shows a count only where the view narrows the shelf, and no visible heading, label or link text appears twice on the page; four views as swing tags across the top (the heading and tags stay pinned under the site header from `lg`, window at least 720px tall, until the section ends; the large frame pins beneath them via `--shelf-head`) — new arrivals, most popular, under ₹15,000, most hand-work — the last chosen remembered in `localStorage` only; each tag's count is the total its "See all" page lists; most popular leaves out what new arrivals shows, the other two state their rule exactly; each view is one wide register of the shop, one feature and six, `wide`, `ShopRegisters` with `numbered={false}`, `fitViewport={false}` — beside the tab column the window rule squeezed the small plates into landscape strips, so there they keep 5:6 and the feature takes their height — `categoryLabel="mixed"` and `compactAdd`), the colours (`shop-by-colour.tsx`: `DyePots` over the whole store, by the owner's choice, 2026-12-01; the type pages had the same section until the owner removed it from them the same day — a grid of dye buttons with the number on sale; the first chosen on arrival and then stepping on by itself; the chosen one floods the section with that dye and opens its `colourStories` account with a link to `/shop?dye=`; its three lines of copy are `homeColours` in `home.ts`; the home page is its only user), the craft in one band (`craft-band.tsx`: the film `public/video/opening.mp4` in a plain `<video>` with the browser's controls in a 4:5 frame (the file is 9:16, so about 30% of its height is trimmed), 22rem wide at most, never autoplaying, with no claim about where or by whom it was made until the store confirms it; the six stages from `processPhases`, `totalSteps`), the heritage line (`heritage-thread.tsx`, the owner's choice, 2026-12-02: the seven heritage pages as dye dots on one pen line, the pointed or focused one named large; a plain list below `lg`; the section keeps one unbleached-cotton ground (`.cotton-cloth` in `globals.css`), so only the line and dots carry the dyes; it steps along by itself; from `lg` a mouse or keyboard focus on a stop opens a quick view drawn as a drop of that stop's dye spreading open (`dye-drop-peek.tsx`, with "Read more"; the owner's choice, 2026-12-04); each stop opens a hidden page at `/story/<id>` (`story-pages.ts`: arranged from existing copy, `noindex`, in no menu or sitemap)), the family (on the `cotton-100` tint, so it stands apart from its plain neighbours), and last "Before you buy" (`before-you-buy.tsx`: six buying questions answered from `faq.ts` via `homeBuyingFaqs` in one ruled single-open list, the first open, a resting mouse opening one and closing the one before (`openOnHover`, the owner's choice; the answer glides over 380ms); beside it, on the page ground and sticky from `lg`, the heading, one line and a "Shop all pieces" button and links to `/contact` and `/faq` — no card, no ticks, and it answers nothing itself). The colours section uses the `colourStories` names ("Myrobalan gold", "Brown"), which differ from the shop filter's `Dye` names ("Myrobalan yellow", "Katha brown"). "Shop by type" shows each type's lowest price and is a swipeable row on a phone. Surfaces and pictures on the home page share one corner, `rounded-xl` (small thumbnails and price links `rounded-lg`), and every button, there and site-wide, is `rounded-btn` (6px, never a pill; chips and tags may be); cards in the shop grid stay square. Painted borders (`KalamBorder`, `components/motion/kalam-border.tsx`) edge the hero and the top of every page's footer, and the home page has no other ornament: no rules under headings, corner diamonds, centre medallion or section numbers (removed 2026-12-01 to calm the page). The line drawings (`components/motion/kalam-motif.tsx`) are new drawings made for the site, not traditional motifs, and must never be described as one or given a meaning. The shop is `ShopView` (`src/components/shop/shop-view.tsx`) at `/shop` and `/shop/<category>`. Old shop-filter links of the shape `/?dye=…` are redirected (308) to `/shop` by `has`-query rules in `next.config.mjs`; a bare `/` is the home page. Internal links to the shop point at `/shop`, never `/`.

- **Every piece, price and count on the home page comes from the shop's own
  queries.** The hero reads `getHeroPieces()` (signed work, then featured, in stock
  only) and falls back to the five category slides (`homeCategorySlides`) when fewer
  than two can be bought — a reference-only production database has none. The shelf
  is `getProducts({ inStockOnly: true })`; the colour counts are one
  `getTypeDyes()` read, and the opened colour links to `/shop?dye=<slug>`; the price
  bands' counts are one cached read of prices (`readBandCounts`). The hero's proof row (`homeHero.proof`) reads
  `site.shipping`; each term links to the page that states it.
  Nothing numeric is written into `home.ts`.
- **Colour ids and dye slugs are joined in one place**, `colourDyeSlug` in
  `src/content/process.ts`, read by `toPotStories` (`components/types/pot-stories.ts`,
  the home page) and `/heritage/colours`.
- **The family section is `components/home/family-profiles.tsx`**: five panels side by side
  (stacked below `lg`), one per person, each showing `familyPhoto` or else a flat ground of the
  person's dye (the darkened cloth swatch read as a failed photograph; the family pages still use it). A mouse resting 120ms on a panel opens it — it takes
  six and a half parts of the row's width to the others' one (`flex-grow`, 700ms, the text fading up as it widens — the first animation, which the owner
  chose over every later retiming, so do not retime it unasked; an exception to the motion
  language below; a panel with no photograph shows faint initials; none
  under reduced motion) — and leaving keeps the last one open; a tap or keyboard focus opens one too. A closed
  panel is a strip with the given name (written up the foot of the strip from `lg`, clear of a face); the open one
  shows generation, role, name, line, up to three pieces credited to the person
  (`getArtisanProducts`, cached under `catalogue` in `page.tsx`, hidden on a phone) and "Read
  more". Each panel is a `button` with `aria-expanded`. Three things move on their own: the hero, the heritage line and the colours (the
  owner's choice, 2026-12-02), the last two through `useAutoCycle` (5s; waits under a mouse, keyboard focus,
  off screen; starts from the first again when the mouse leaves; never under reduced motion), each with its
  own pause button. The shelf frame changes only when the reader points or picks.
  The craft band (`craft-band.tsx`) lists the six stages, each with its step count and `question`, and offers
  "Shop pieces made this way". "Before you order" ends the page and carries
  `data-page-end`, so the footer's painted edge follows it directly, with no gap.
  Every field is mapped from `family.ts` in `page.tsx` via
  the helpers in `family.ts` (`familyGeneration`, `familyGivenName`,
  `familyPhoto`, `familyWorkshopNote`, `familyHref`); the component holds no
  copy. Each profile links to the person's own page.
- **Each family member has a page at `/our-story/<id>`**
  (`src/app/our-story/[member]/page.tsx`): introduction, story (`body`), in the
  workshop (`more`), on the record (honours/quote — only where they exist),
  pieces credited by `Product.artisan` (`getArtisanProducts`), and the rest of
  the family. Headings only; never add biography that `family.ts` lacks.
- **Portraits:** `public/images/family/*.jpg` are still placeholders. While
  `familyPortraitsReady` is false, `components/family/family-frame.tsx` shows a
  real photo where `familyInterimPhotos` has one (Viswanath Reddy) and otherwise
  a swatch of the workshop's painted cloth in the person's dye (decorative,
  never alt-texted as a portrait). Set it to true when real portraits arrive.
- **The store takes no commissions** (removed at the owner's request,
  2026-11-29). There is no `/custom` page, form, upload route, admin screen or
  email; `/custom` and `/commission` redirect (308) to `/shop`. The FAQ's
  `custom` entry says no, so the assistant answers the question rather than
  guessing. Do not add "have one painted", "drawn to order" or "custom design"
  copy anywhere. The `CommissionRequest` and `CommissionReference` tables were
  kept so earlier requests stay in the account export and are detached on
  account deletion; dropping them is a separate, deliberate migration.
- **The header is the same on every page**: five short doors (the owner's choice, 2026-11-30)
  — Shop (mega menu), New, About us (`/our-story`), Heritage (a menu of `heritageModules` less
  /our-story, the 23 steps among them) and Contact. Labels are small tracked capitals. The Shop
  panel is the five kinds of piece as photograph tiles in one row (name and line under each,
  wrapping, never truncated) beside a Collections column ending in "Shop everything". The Heritage
  panel is the same panel (`MegaPanel`): five of its pages as photograph tiles, the rest under
  "More to read" with an "All Heritage" button (the owner's choice, 2026-12-03: both menus stay
  minimal and alike). The chat window is plain white with grey rules and a madder header (`.chat-theme` in `globals.css`), and centres on the page when maximized.
- **The shop is laid out as a painted register** (`shop-view.tsx`,
  `shop-registers.tsx`). The header carries the title, the buying terms as
  swing tags and the dye pots, each a link that toggles `?dye=` and keeps every
  other filter. Each page of twenty (`SHOP_PAGE_SIZE`) is four registers of five: one framed feature
  plate (two columns, two rows from `lg`; full width and landscape below it)
  and four pieces, the feature swapping sides each register, with a
  `KalamBorder` between them. From `lg` a full register is sized to the window
  (`100svh` less the site header and the shop bar, which is one row from `lg`),
  so the feature and its four are seen in one screen; the plates take the spare
  height (`fillPlate`), never the text. Pieces carry a listing number from `from`, so it is
  stable across pages. `.swing-tag` and `.tag-chip` (`globals.css`) are shapes cut
  with `clip-path`, which also clips a focus ring, so the link around a tag
  carries the ring, never the tag. A selected pot's `sr-only` note needs the
  link to be `relative`; without it the note was placed off the edge of the
  scrolling rail and widened the page on a phone.
- **The shop header answers colour and price in one tap.** Dye pots and price
  tags are links built by `shopHref` in `shop-view.tsx`, which keeps every other
  filter and writes repeated values as repeated params (`?dye=a&dye=b`) — the
  shape the filter panel and `AppliedFilters` read. A comma-joined value showed
  as one unremovable chip. The price bands are one list, `src/lib/price-bands.ts`,
  read by the header and the filter panel. The applied-filter chips live inside
  the sticky bar (`appliedSlot`), so the reason a list is short stays on screen.
- **The shop on a phone is its own layout, not the desktop one squeezed.** The
  header drops the breadcrumbs and eyebrow (the "Everything" tag is the way up)
  and states the buying terms as one line, so the first piece is on the first
  screen. The sticky bar is two short rows — types, then Filter · Sort · count —
  arranged with `order-*` in `shop-subnav.tsx` so the filter control renders
  once and keeps its state; applied chips scroll on one line rather than
  growing the bar. Feature plates run edge to edge (`max-sm:-mx-5`) and small
  cards show only their number. Measured at 390px: bar 189px → 109px, first
  piece 892px → 683px.
- **Shop cards carry "Add to bag"** (`QuickAdd`, `quick-add.tsx`), above the
  stretched link at `z-10` like the wishlist heart. It shares `useAddToCart` with
  the product page's button; a failure (a piece sold meanwhile) refreshes the
  grid so the card goes. The feature plate also shows the piece's `summary` and
  `artisan`, both columns the card already selects.
- **The grid lists only what can be bought.** `ShopView` always passes
  `inStockOnly: true`. Sold pieces live at `/archive` (`getSoldProducts`), keep
  their product pages, and are never in the grid beside available work.
- **"Similar" never recommends a sold piece.** `getRelatedProducts` filters on
  stock. The product page asks it for nine (one feature and eight) and adds
  "Other kinds of piece" from `getOtherTypes`: every other type with something on sale
  (a chip with its count) and eight in-stock pieces taken in turn from each type. The
  rating sits under the name as five stars (`star-rating.tsx`) linking to `#reviews`;
  with no reviews it says so and fills nothing. The detail accordion takes
  `openOnHover`: a moving mouse resting 250ms opens an item, leaving the list closes
  what hovering opened, a click keeps it, and scrolling never opens one. `src/lib/shop-visibility.int.test.ts` pins both rules.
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

The typewriter search placeholder, the marquee, the grid story cards, the
Explore menu and the footer's giant wordmark were removed in Phase 5. Each was
decoration or a second way to reach something the page already offered. If one
is proposed again, the question is what it does that the page does not.

**Restored at the owner's request (2026-11-28): the back-to-top button and the
chat assistant ("Lakshmi").** Both live in `components/layout/floating-dock.tsx`
again — back-to-top (`back-to-top.tsx`) on every page, the assistant
(`components/assistant/store-assistant.tsx`, loaded lazily) everywhere except
`/admin`. The panel has a maximize button (a large window on a desktop with a scrim and every suggestion in two columns, the whole screen on a phone); it restores on close. The endpoint is `app/api/assistant/route.ts`, rate-limited by the
`assistant` limit. It answers from the written knowledge base
(`content/assistant.ts`, `lib/assistant/local.ts`) unless the AI path is
switched on with all of `NEXT_PUBLIC_ASSISTANT_AI=1`, `ANTHROPIC_API_KEY` and
`ASSISTANT_DAILY_LIMIT` (`lib/assistant/ai-config.ts`); a key alone does
nothing. Each paid call first claims one unit of a store-wide daily budget in
Upstash (`daily-budget.ts`), which fails closed to the written answers. The
privacy page names Anthropic only when the switch is on. Do not remove either again without the owner asking.
The assistant no longer holds answers of its own: `content/assistant.ts` keeps
only match keywords per FAQ id and joins each answer from `content/faq.ts`
(throwing at import if an id is missing or drafted), and the model's reference
is every published FAQ. The FAQ must not speak as the assistant. On a phone
product page the launcher stays retracted over the gallery and appears when the
reader scrolls back up.

What remains, and why:

- **The announcement bar** is one static line (`announcement` in `site.ts`):
  the free-shipping threshold and the delivery window, "from dispatch" because
  that is what `/shipping` says. It says nothing about the craft.
- **The floating WhatsApp button** shows only on `/journal` and `/contact`,
  where a visitor is reading or about to write. Everywhere else the
  mobile tab bar is enough and a fixed button covers content.
- **Collections** is a child of the Shop menu, not a door of its own. The eight
  heritage pages are reached from the Heritage menu, `/heritage` and the footer.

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

**Two, both asked for by the owner (2026-12-03), and no more.** `site-intro.tsx` plays a
drawn curtain for about eight seconds on a first visit, and again only after 30 days
(`lib/intro-frequency.ts`, the owner's brief of 2026-12-05), and then shows one small
welcome message, a hanging scroll at the bottom left (the owner's choice, 2026-12-04), which
closes itself. The two never repeat each other: the
curtain names the store and town, the message greets and offers a way in. Copy is `siteIntro` in `home.ts`. The
curtain is lifted by CSS alone, skipped by a click or Escape, not shown under reduced
motion, and neither appears on admin, checkout, order or tracking pages. A stored
`svl_intro_off` key turns both off; the audit, `shots` and e2e scripts set it, so they do not
measure the curtain or the message: check those two by eye. The announcement bar is
server-rendered and hidden *before paint* by an inline script in the root layout, not in an
effect. Deciding it in an effect either shifts the page down 36px on every first load or
flashes the bar at everybody who has closed it.

## Section dots, footer and /collections (2026-12-05)

- **The home page has section dots** (`section-dots.tsx`, list in `homeSections`): from `xl` with a
  mouse only, 24px targets inside the page margin, scrolling through `lib/smooth-scroll`. A new home
  section needs an `id` and an entry.
- **The footer has four groups** (Shop, Collections, The Craft, Help), no destination twice.
- **/collections is where to look around**: picture cards with live counts, `ShopByType` (tiles with
  the categories' Telugu names, and price ranges), then `content/explore.ts` in three groups. It is a
  page, not a menu: the removed Explore menu and the old welcome dialog stay removed.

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

## A backported React fix (remove it with the Next upgrade that carries it)

The React inside Next 15.5.29 does not rewind its place in the server document
when it retries an element that suspended during hydration (children still
streaming). It threw error 418 at random on `/` and `/shop` and rebuilt the page.
`scripts/webpack/react-hydration-replay-loader.cjs` adds the lines React 19.3 has,
at build, to the browser bundle only, and **fails the build** if the source no
longer matches. `scripts/e2e/specs/hydration-replay.mjs` forces the race in a
browser both ways; when its "without the backport" step starts failing, delete
the loader, the `webpack` entry in `next.config.mjs` and both tests. `dev:next`
runs Turbopack, which does not apply it.

## Product page and footer (the owner's choices, 2026-12-02)

- **The first screen buys the piece.** From `lg` the gallery's height comes from the
  window (`ProductGallery fit`), so it crops with `object-cover`; the whole piece is in
  full screen. Badge to facts must fit a 1366×768 window: add nothing to that column
  without measuring.
- **The first screen follows the big marketplaces:** the photograph, the details (cloth, size,
  hand-work, colours, maker, how it was made, the story in the drawing), and a buy box in stacked
  blocks: price, delivery, availability, Add to bag and Save to wishlist as two full-width buttons,
  then ships from / sold by / questions (`buyBox`, read from `site`). Returns and payment live once,
  in the icon row under the name, not twice. Three columns from `xl`, two below with the buy box under
  the details. The photograph opens large on a click; no "Full screen" button, no caption, and no
  hover zoom (the owner removed it); hovering a thumbnail shows that photograph.
- **The page is wider than the rest of the site** (`max-w-[1840px]`, like the marketplaces) so the
  photograph can be large; the name carries a four-icon assurance row (`trustRow()`).
- **Under it:** "Product details" in two columns of disclosure lists (no empty margins), then twelve
  related pieces in one scrolling row with arrows (`ProductRail`, `getRelatedProducts`) and nothing
  else: no side cards, no "other kinds of piece", no recently-viewed rail on this page. **Reviews are the
  last section**: the average and a per-star breakdown on the left, the list on the right.
- **The footer shows only on the main pages** (`footer-gate.tsx`: home, shop and its
  categories, new arrivals, our-story, heritage, contact). Any link a page needs must
  therefore be in the page itself; checkout carries its own terms and privacy links.

## Type-page catalogue and disclosure lists

- **Listing quick view (the owner approved, 2026-12-02).** `/shop`, the type pages,
  collections (new arrivals included) and search wrap their cards in `QuickViewList`;
  `ProductCard` then shows a "Quick view" button (hover or focus with a mouse, always
  visible otherwise). **On a listing nothing opens on hover or rest** and a click on the
  card still opens the product page; the home shelf alone keeps its resting-mouse
  opening. One window, `components/shop/quick-view.tsx`. The listing reads the rest
  of a piece from `/api/quick-view/<slug>` (rate limited, live pieces only, no-store).
- **Type pages are for shopping (the owner's choice, 2026-12-02).** The long reading was
  moved off them and must not come back: the saree-making steps are on
  `/heritage/craftsmanship#saree-making`, the cloth guide on `/heritage/colours#cloths`,
  and hand-against-print only on `/our-story`. A type page links to them under its facts.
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

## Kokonut UI pieces (the owner approved all ten, 2026-12-04)

`components/kokonutui/` holds adapted registry code; pages use it only through the wrappers in
`components/enhancements/`, which lazy-load it (`motion` and `vaul` must stay out of first load).
Wording is in `content/enhancements.ts`. Re-adding a component with the shadcn CLI overwrites the
adaptation: sample data, fake cards and tax, external images and Tailwind v4 classes come back.

| Piece | Where | Rule |
| --- | --- | --- |
| receipt-printer | order confirmation | figures arrive formatted from the stored order; no tax line |
| signature-pad | gift tag on confirmation | browser only; nothing sent or stored |
| smooth-drawer | checkout below `lg` | reads the order; never places or pays |
| slide-to-confirm | customer cancel, coarse pointer | `requestSubmit()` on the existing form; the button stays |
| hold-button | admin order set to Cancelled | same `updateOrderStatus`; a plain confirm remains for those who cannot hold |
| save-button | quick view | the existing `toggleWishlist`; `/api/quick-view` reports `saved` |
| pull-cord | footer | a second theme switch |
| location-picker | /contact | a drawing, said to be one; no streets, bearings or distances; Maps only on a press |
| page-flip | /heritage/craftsmanship | pages built from `processPhases` |
| lightbox-grid | motif pages | catalogue photographs only (`lib/motif-photos.ts`) |

`scripts/e2e/specs/enhancements.mjs` covers them.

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
  for enforcing it, together with a test-mode Razorpay checkout (`docs/launch-checklist.md`).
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
