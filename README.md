# Sri Vijaya Lakshmi Fine Kalamkari Arts

E-commerce and storytelling site for a family store in **Srikalahasti, Tirupati district, Andhra Pradesh**, painting traditional Srikalahasti pen Kalamkari — freehand, with natural dyes only.

Next.js 15 (App Router) · TypeScript · Tailwind · Prisma · Auth.js · React Three Fiber · GSAP · Lenis · PWA.

---

## Quick start

This project needs a PostgreSQL database — see [The database](#the-database)
for why, and for a one-line Docker container if you do not have one.

```bash
npm install
cp .env.example .env          # set DATABASE_URL, DIRECT_DATABASE_URL, AUTH_SECRET
npm run setup                 # prisma generate + migrate deploy + seed
npm run placeholders
npm run dev
```

Open <http://localhost:3000>.

Generate an auth secret with `npx auth secret`, or:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### Signing in locally

There is no SMTP account required. With `EMAIL_SERVER_HOST` blank, sign-in links are **printed to the terminal** instead of emailed — look for the boxed link in the `npm run dev` output. This override is refused outright in production.

The seed creates an admin user (`SEED_ADMIN_EMAIL`, default `admin@example.com`). Sign in as that address to reach `/admin`.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | generate, apply migrations, build, snapshot action ids |
| `npm start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest — the pure logic (money, schemas, markdown, serialisation) |
| `npm run test:watch` | The same, in watch mode |
| `npm run setup` | generate + migrate + seed, in one go |
| `npm run db:migrate` | Create and apply a migration after a schema change |
| `npm run db:deploy` | Apply pending migrations (what CI and production run) |
| `npm run db:seed` | **Development only.** Wipe, then load reference data, the 43 sample pieces and an admin. Refuses a non-local database |
| `npm run db:seed:reference` | **Production-safe.** Reference data and the admin only, no products; additive and idempotent. Needs `SEED_ADMIN_EMAIL` |
| `npm run db:seed:sample` | The sample catalogue on top of existing reference data (development and staging) |
| `npm run db:reset` | Wipe, re-migrate and reseed (destructive) |
| `npm run db:studio` | Prisma Studio — a raw database browser, for inspection; pieces are managed in `/admin/products` |
| `npm run db:push` | Push the schema without a migration. Local spikes only. |
| `npm run placeholders` | Write placeholder images (`--force` to overwrite) |
| `npm run smoke` | End-to-end test of the purchase path against a running server |
| `npm run test:e2e` | Real-browser suite against the production build, on its own throwaway PostgreSQL (needs `npm run build` first; see CLAUDE.md) |

Schema changes go through **migrations**, not `db push`. `prisma/migrations/`
is the history; `npm run db:migrate` adds to it.

### The smoke test

`npm run smoke` drives the real server actions over HTTP — add to cart, read the
cart, place a COD order — then asserts against the database that the order was
created with the right total, the stock decremented, the cart emptied and a
timeline event was written. Run it against a production build:

```bash
npm run build && npm start     # one terminal
npm run smoke                  # another
```

It exists because two of the bugs found while building this were invisible to
`tsc`, `eslint` and `next build`, and only appeared when the code actually ran.
See below.

Action ids come from a snapshot written at the end of `npm run build`
(`.next/smoke-action-ids.json`). Reading the live manifest instead is
unreliable: a running server can rewrite it to hold only the actions it has
had reason to load, and the test then fails on actions that are perfectly fine.

### Unit tests

`npm test` covers the logic that is worth testing in isolation — `computeTotals`
(what a customer is charged), every Zod schema, the markdown renderer's escaping
(its output goes through `dangerouslySetInnerHTML`, so those are security tests),
the newline-delimited list serialisation, order-number generation, and the
shape of the header, footer and FAQ (every link resolves to a real page). No jsdom, no database, no mocks of the framework:
the paths that need a real server are covered by the smoke test above.

---

## What you need to replace before launch

These are the only things standing between this and a live site. Each is deliberately obvious rather than plausible-looking, so none can ship by accident.

| What | Where | Notes |
| --- | --- | --- |
| Email, phone, WhatsApp | `src/content/site.ts` → `site.contact` | Empty by default. An unpublished channel renders as nothing rather than as a dead link — read them through `contactEmail()`, `contactPhone()`, `whatsappHref()`. WhatsApp wants digits only, country code first. |
| Product photography | `public/images/products/` | Four views per piece. Paths are set in `prisma/seed.ts`. |
| Family photographs | `public/images/family/` | Five portraits. |
| Store and journal images | `public/images/store/`, `public/images/journal/` | |
| Open Graph images | `public/images/og/` | 1200×630. |
| App icons | `public/icons/` | 192 and 512, plus maskable variants with safe-zone padding. |
| Social links | `src/content/site.ts` → `site.social` | Empty by default; unset links simply do not render. |
| Shipping rates | `src/content/site.ts` → `site.shipping` | In paise. |
| Street address | `src/app/contact/page.tsx` | Currently town-level only. Add the full address if the store wants it published. |
| Privacy & terms | `src/app/privacy`, `src/app/terms` | Written against what the code does; have a qualified person review the wording before trading. |
| Seller and grievance details | `src/content/site.ts` → `site.business` | Registered name, address, GSTIN, grievance officer, contact and response time. Empty by default; each renders only when set. Supply real values only. |
| Analytics (optional) | environment | `NEXT_PUBLIC_ANALYTICS=1` turns on cookieless Vercel Web Analytics; also enable it in the Vercel dashboard. Off by default. |
| Award photographs | `src/content/family.ts` → `awards` | Ten containers, numbered. Point `image` at each certificate and add a `title` when the citation is confirmed — the grid, quick view and full-screen viewer already work. |
| Workshop film | `src/app/our-story/page.tsx` → `WorkshopVideo` | Pass `src`. Until then the frame says plainly that the film is being cut, rather than showing a play button that does nothing. |
| Comparison photographs | `src/app/our-story/page.tsx` → `evidence` | Four detail shots for the hand-against-printed carousel. Each caption already describes exactly what its frame needs to show. |
| SMTP credentials | environment | Without them nothing is emailed; messages are printed to the server console instead. |
| Razorpay keys + webhook secret | environment | Without them the online payment option is not offered and cash on delivery is used. |

The placeholder images are flat woven swatches in the store's dye palette, obviously synthetic so nobody mistakes one for real work. Files ending `.jpg` contain PNG bytes; the extension is kept so real photography drops in without touching the seed data, and Next's optimiser detects format from the bytes.

---

## Architecture

```
prisma/
  schema.prisma          Catalogue, orders, auth, commissions, journal
  seed.ts                35 products, 30 fabrics, 10 motifs, 5 journal entries
scripts/
  audit/                 layout, contrast and ink audits, screenshots
  build/                 production env check, server-action snapshot
  dev/                   npm run dev, placeholder images, docs PDF
  e2e/                   real-browser suite (npm run test:e2e)
  smoke/                 purchase smoke test (npm run smoke)
docs/                    deployment, launch checklist, runbooks, site documentation
src/
  auth.ts                Auth.js config (Google + email magic link)
  app/
    page.tsx             Home (editorial; the shop is /shop)
    shop/[[...category]] Shop index and the five category routes
    product/[slug]       Product detail
    process/             The 23 steps, scroll-driven
    our-story/           The family
    journal/             Journal index and posts
    contact/  care/  shipping/  privacy/  terms/
    cart/  checkout/  orders/track/  account/  wishlist/  search/  signin/
    admin/               Dashboard, orders, customers (read-only), catalogue (create, edit, photographs, archive), enquiries
    actions/             Server actions: cart, checkout, forms, admin, account
    api/                 Auth.js handler, Razorpay create/verify, Razorpay webhook
  components/
    three/               R3F scenes and the cloth shader
    process/             The scroll journey
    shop/  cart/  checkout/  orders/  admin/  account/  forms/  layout/
    ui/  motion/  providers/
  content/               site.ts · process.ts · family.ts · faq.ts —
                         all editorial copy
  lib/                   prisma · queries · cart · totals · orders · payments ·
                         order-payment · order-access · validation · markdown ·
                         errors · mail/
```

### Where the writing lives

All narrative copy is in `src/content/`, not scattered through components:

- **`site.ts`** — business identity, navigation, shipping. One source of truth.
- **`process.ts`** — the 23 steps in six phases, the dye index, and the "what we never use" list.
- **`family.ts`** — the five family members and the three story chapters.

`family.ts` follows a strict editorial rule: state only what is known publicly or was given by the store, and stay with the craft where the record is silent. No invented biography, no fabricated quotes. The one quoted line is on the record.

---

## The process page

Two things move as the reader descends `/process`:

1. **The wash behind the page** interpolates continuously through the seven pot
   colours in the order the craft reaches them — kasim, madder, myrobalan,
   indigo, green, catechu, and back to the myrobalan cream the cloth started
   from. The tone is written to a CSS variable on scroll rather than to React
   state; twenty-three steps must not re-render on every tick.
2. **The cloth in the frame** moves through twelve states, from loom-white
   cotton to a finished painted saree. It is the same layered SVG the home page
   uses for its eight stages, extended with explicit layer control so one
   drawing can be walked at two resolutions. Below `lg` it becomes a slim strip
   rather than a pinned panel.

Readability is not left to chance: the dye sits on a fixed layer *behind* the
text, every block of prose sits on a themed card, and only the frame furniture
sits on the dye directly — with a light/dark ink stated per tone rather than
computed, because a luminance formula gets myrobalan gold wrong.

`/process` no longer holds a WebGL context. The layered drawing shows the same
cloth *with its motifs*, which the shader could not, and a long scroll page is
the worst place to keep a canvas alive on a phone.

---

## Motion and 3D

There is no 3D scene and `three` is not a dependency (the home-hero scene was
removed). Motion is GSAP and CSS: Lenis and GSAP share **one** rAF loop (GSAP's
ticker drives Lenis), Lenis is not mounted at all under reduced motion, and
touch scrolling is left native. Under `prefers-reduced-motion` decorative
motion stops but content still resolves to its final state. See `CLAUDE.md` for
the rules that apply if a scene is ever reintroduced.

---

## E-commerce behaviour

The catalogue is almost entirely **one-of-one** pieces, which changes several defaults:

- Stock is re-checked and decremented **inside the checkout transaction** with a conditional `updateMany`. Two people reaching the same saree cannot both buy it.
- Prices are read from the database at checkout, never from the request body.
- Quantity steppers are hidden where stock is 1, because they would be meaningless.
- Sold-out product pages point back at the shop rather than a dead "notify me".
- Cancelling an order in the admin returns its pieces to the catalogue.
- Money is integer **paise** everywhere, formatted exactly once in `formatPrice`.

Guest carts live in an httpOnly cookie and are merged into the user's cart on sign-in.

Order tracking requires **both** the order number and the matching email — a guessable reference alone must never expose an address and phone number.

### Payments

Cash on delivery works out of the box. Razorpay is wired end to end
(`src/lib/payments.ts`, `src/app/api/razorpay/route.ts`) but inert without keys —
with none set, the online option is simply not offered rather than faking
success. The signature check is timing-safe and also verifies the payment
belongs to *that* order.

Two things report a successful payment: the browser, when the checkout widget
hands back a signature, and the **webhook** at `/api/razorpay/webhook`, which
arrives server-to-server. Either can be first and either can be the only one to
arrive — a customer who closes the tab the instant the payment clears produces
the webhook and nothing else. Both come through `confirmOrderPaid()`
(`src/lib/order-payment.ts`), which claims the order with a conditional update,
so whichever wins sends the receipt and the other is a no-op. Webhook delivery
is at-least-once; anything added there must stay idempotent.

The webhook verifies the **raw request body** before parsing it — re-serialising
a parsed object produces different bytes and a signature that never matches.

### Email

`src/lib/mail/` — order confirmation, dispatch, cancellation, return requests,
and store-side notices for new orders and enquiries. It reuses the
SMTP configuration Auth.js already uses for magic links rather than introducing
a second mail setup.

**Nothing is delivered outside `NODE_ENV=production`.** In development every
message is printed to the console in full and dropped, so a dispatch notice can
never reach a real customer from a developer's laptop. Sending never throws
either: an order that succeeded must not be reported as failed because a mail
host was slow.

---

## Accessibility

Built to WCAG 2.2 AA rather than retrofitted:

- Skip link; one `<h1>` per page; headings in order.
- Every interactive target is at least 44×44 px.
- Visible focus rings everywhere, never removed.
- Radix primitives for menus, dialogs and selects — correct roles, focus trapping and Escape handling.
- Native `<select>` for sorting and states: smaller, faster, and the OS picker on a phone.
- Filters live in the URL, so a filtered view is shareable and survives back/refresh.
- Live regions on result counts, cart quantity, gallery position and process phase.
- Honeypot fields are `aria-hidden` and `tabIndex={-1}`.
- `maximum-scale=5` — pinch-zoom is never disabled.
- Under `prefers-reduced-motion`, decorative motion stops but scroll-driven **content** still resolves to its final state. The preference is *subscribed*, not sampled once, so turning it on mid-session takes effect without a reload.
- **Text is never streamed into an `aria-live` region.** A completed message is announced once, from a dedicated `sr-only` region; streaming into a live region makes a screen reader announce every few tokens.
- Filter state is visible outside the mobile filter sheet as dismissible chips, so a closed sheet never leaves a short list with no visible reason for being short.

Colour choices come from the dyes themselves and are checked for contrast; the hero has a gradient scrim so text stays legible across the whole dye sweep.

---

## Light and dark

Both palettes are sampled from the same dyes; the dark one is defined
independently in `globals.css` as "the store at night, or an indigo vat", with
madder lifted in value so it still reads against a dark ground. `next-themes`
drives it, defaulting to the system preference, with a toggle in the header and
in the mobile drawer.

---

## PWA

`public/manifest.webmanifest` plus a conservative service worker (`public/sw.js`):

- Navigations and API calls: **network-first.** Stale prices or stale stock on a one-of-one catalogue are worse than failing offline.
- `/_next/static/*`: cache-first (content-hashed, immutable).
- Images: stale-while-revalidate, capped at 80 entries.
- Cart, checkout, account, admin, sign-in and all POSTs: **never cached.**

Registered in production only; in development any existing worker is actively unregistered. The phone tab bar hides on checkout, where navigating away is a lost order.

---

## The database

**PostgreSQL, in development as well as production.** This is not a preference.
The site is deployed to serverless functions, whose filesystem is read-only and
thrown away between invocations, so a SQLite file has nowhere to live — the
first deployment ran on SQLite and served the error boundary on every page,
because the build wrote `prisma/dev.db` into the build container and nothing
that answered a request afterwards could see it.

Developing on the same engine you deploy on also stops a specific class of bug
reaching production: SQLite's `LIKE` is case-insensitive for ASCII and
Postgres' is not, so a search filter that works locally can return zero rows
live. That is why `buildWhere` in `src/lib/queries.ts` states
`mode: 'insensitive'` explicitly.

Two connection strings, and they are not interchangeable:

| Variable | Endpoint | Used by |
| --- | --- | --- |
| `DATABASE_URL` | **pooled** | every query the app makes |
| `DIRECT_DATABASE_URL` | **unpooled** | `prisma migrate` only |

Each serverless invocation is its own process holding its own connection, so an
unpooled `DATABASE_URL` exhausts the connection limit under real traffic.
Migrations take an advisory lock for their duration and a transaction pooler
cannot hold one, so they need the direct endpoint. On Neon the two differ by
`-pooler` in the hostname; on a plain Postgres with no pooler, set both the
same.

For a local database without depending on the network:

```bash
docker run -d --name svl-pg \
  -e POSTGRES_USER=svl -e POSTGRES_PASSWORD=devpass -e POSTGRES_DB=kalamkari \
  -p 5432:5432 postgres:16-alpine
```

---

## Deploying to Vercel

Vercel detects Next.js and needs no `vercel.json`. Everything below is done
once.

**1. Create the database.** Neon's free tier is enough
([neon.tech](https://neon.tech), or add it from Vercel → Storage). Copy both
connection strings — the pooled one (host contains `-pooler`) and the direct
one.

**2. Set the environment variables** in Vercel → Settings → Environment
Variables, for **Production**. A Production build is checked by
`scripts/build/check-env.ts` and fails, naming the variable, if `AUTH_SECRET`,
`NEXT_PUBLIC_SITE_URL` or the database URLs are missing or unsafe. Preview is
different — see "Preview deployments" in `docs/deployment.md` (its own database, no
SMTP, Razorpay test keys):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the **pooled** Neon string |
| `DIRECT_DATABASE_URL` | the **direct** Neon string |
| `AUTH_SECRET` | `npx auth secret`, or `openssl rand -base64 32` |
| `NEXTAUTH_URL` | optional; if set, `https://yourdomain` (never localhost) |
| `NEXT_PUBLIC_SITE_URL` | `https://yourdomain` |

Optional, and each degrades cleanly when absent:
`AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`, the `EMAIL_SERVER_*` block plus
`STORE_NOTIFICATION_EMAIL`, `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`/
`RAZORPAY_WEBHOOK_SECRET` (all three or none).

`NEXT_PUBLIC_SITE_URL` is worth setting even though the build no longer breaks
without it: `absoluteUrl()` falls back to Vercel's own injected domain, which
is right for a preview but wrong for a custom domain, and it is the value
behind every canonical tag, Open Graph image and `sitemap.xml` entry.

**3. Seed the reference data, once.** The build applies migrations but
deliberately does not seed — a build that re-seeds is a build that can overwrite
live data. `db:seed:reference` creates the categories, fabrics, motifs, dyes,
journal entries and the admin account (`SEED_ADMIN_EMAIL`, required), adds only
what is missing and creates **no products**. Against the **direct** URL, from your
machine:

```bash
DATABASE_URL="<direct-url>" DIRECT_DATABASE_URL="<direct-url>" SEED_ADMIN_EMAIL="you@yourdomain" npm run db:seed:reference
```

**4. Deploy.** Push to `master`.

`npm run build` runs `prisma generate && prisma migrate deploy && next build`,
so migrations are applied on every deploy and there is no separate step. Node
is pinned to `>=20` via `engines`.

Point the Razorpay webhook at `https://yourdomain/api/razorpay/webhook`,
subscribed to `payment.captured`, `order.paid` and `payment.failed`.

Point the Razorpay webhook at `https://yourdomain/api/razorpay/webhook`,
subscribed to `payment.captured`, `order.paid` and `payment.failed`.

A `Content-Security-Policy-Report-Only` header ships enabled. Watch the reports,
then rename the header to `Content-Security-Policy` to enforce it — the two
allowances it still carries (`unsafe-inline` for the JSON-LD blocks and Next's
bootstrap, `unsafe-eval`, which three.js shader compilation once needed and which can be
dropped once the reports confirm nothing else uses it) are documented at the
header in `next.config.mjs`.

Google OAuth redirect URI: `https://yourdomain/api/auth/callback/google`.

Admin routes are gated by `requireAdmin()` as the first statement of **every
admin page**, not only in `src/app/admin/layout.tsx` — a server layout rather
than middleware, because middleware runs on the edge where Prisma cannot read a
user's role. The layout guard alone is not enough: Next renders a layout and
its page concurrently, so a `redirect()` in the layout bounces the browser
*after* the page has already run its queries and serialised the results into
the same response. See "Two traps this codebase already fell into" below.

---

## Two traps this codebase already fell into

Both passed `tsc`, `eslint` and `next build`, and both were only found by
running the thing. If you extend this project, keep them in mind.

### 1. A `'use server'` file may only export async functions

`src/app/actions/forms.ts` exported `initialFormState`, a plain object, for
`useActionState` to use as its initial value. That is a runtime error:

```
A "use server" file can only export async functions, found object.
```

and it does not just break that one export — it takes down **every action in
the module graph**. Add to cart, checkout, contact, commission and reviews were
all dead, while the build reported success.

Non-function values now live in `src/lib/form-state.ts`. Types are fine to
export from an action file (they are erased at compile time); values are not.

### 2. A `redirect()` in a layout does not stop the page from querying

Next renders a layout and its page **concurrently**. The admin layout called
`redirect()` for unauthenticated users, and the browser did bounce to
`/signin` — but the page component had already run its Prisma queries by then,
and the results were serialised into the flight payload of the very response
that carried the redirect. An anonymous `curl /admin` read the dashboard
figures straight out of the HTML.

The fix is `requireAdmin()` in `src/lib/require-admin.ts`, awaited as the first
statement of **every** admin page, not just the layout. If it does not return,
no query runs, so there is nothing to leak. The layout guard remains for
navigation.

The same shape of bug is worth checking anywhere a layout guards data a page
fetches.

---

## Verified state

- `npm run typecheck` — clean
- `npm run lint` — clean
- `npm test` — 73 unit tests pass
- `npm run build` — succeeds; 35 products and 5 journal posts prerendered
- `npm run smoke` — 12/12 checks pass against a production build
- All routes return 200; 404 and error boundaries render
- Sign-in verified end to end (magic link printed to console in dev, session established, admin dashboard reachable)
- Admin routes and order tracking verified to disclose nothing to anonymous requests — an anonymous `curl /admin` returns the sign-in redirect and **zero** database-sourced content
- Degradation verified with nothing configured: `/api/razorpay` returns 503, the webhook rejects an unsigned body with 400 and a forged one with 401, and every email is printed to the console rather than sent

CI (`.github/workflows/ci.yml`) runs all of the above on every push and pull
request, deliberately with no SMTP host and no payment keys — the degraded
configuration is the one most worth exercising.

First-load JS: 103 kB shared, 162–174 kB on the heaviest content routes and
about 181 kB on the home page (the shop). No 3D library is loaded on any route.

---

## Browsing

The shop is the home page: `/` (and `/shop/<category>`) is the working grid —
what can be bought now, filterable, paginated, two across on a phone. `/shop`
redirects to `/` with its query string. Sold pieces are kept apart in the
sold archive at `/archive`; Best Works is on `/collections/premium`. It filters on **story & motif, colour, cloth and price**, all in the
URL. Colour is backed by a real `Dye` relation rather than a text match (see
`CLAUDE.md`), and price is offered as four bands struck against the catalogue's
actual spread rather than as a two-handle slider — bands that cannot return
anything in the current category are dropped rather than shown. Around it sit
pages that are pages rather than filtered views:

| Route | What it is |
| --- | --- |
| `/types/{sarees,dupattas,chunnis,paintings,home-decor,blouse-pieces}` | One per kind of thing the workshop makes. Carries the varieties: every fabric genuinely stocked in that category, grouped by family, counted live. Nothing is listed that cannot currently be supplied. |
| `/collections/{featured-sarees,premium,new-arrivals}` | A collection makes a claim, and a claim needs somewhere to be stated and defended. A query string states nothing. |

Chunnis and dupattas are one garment under two names. Both pages exist because
both words are searched for, and each says plainly that the other is the same
thing rather than splitting the stock into a fiction.

**Ramayana, Mahabharata, Krishna Leela and Tree of Life are surfaced as
one of one** wherever they appear — on the type pages, on the collections,
and above search results when the query names one. Each is weeks of one person's
undivided attention and no composition is ever repeated, so whatever is in the
store is what exists.

---

## First visit

Nothing interrupts a first visit. There is no preloader, welcome overlay or
guided tour: the home page is the shop, and the first thing a visitor sees is
the work. The announcement bar is the only strip above the header; it is
server-rendered and hidden before paint by an inline script in the root layout
for anybody who has closed it.

---

## Accounts and orders

A signed-in customer can edit their name and phone, and keep an address book
with one default. **Editing an address never changes an order**: orders carry
their own snapshot of where they were sent, written at checkout, which is the
whole reason the snapshot exists.

The email address is not editable. It is the identity Auth.js signs the account
in with and the second factor protecting order tracking, so changing it is an
account-recovery operation rather than a profile field.

Orders can be cancelled by the customer while nothing has been drawn
(`PENDING` or `CONFIRMED`). That returns stock to the catalogue in the same
transaction and marks a paid order `REFUND_PENDING` — money is owed, not yet
returned. After that it becomes a written request instead — weeks of one
person's hand are already committed, and a person decides.

**Refunds** are made from the order page in the admin. An online payment is
refunded through Razorpay (the customer is emailed when it starts and again when
Razorpay confirms it); a cash order, or money the store sent itself, is recorded
with the reference that proves it. `REFUNDED` is written only once money has
actually gone back, and `PARTIALLY_REFUNDED` for anything less.

**Returns** are a queue at `/admin/returns`. A customer can open one on a
delivered order within `site.shipping.returnWindowDays` of delivery (7); the
store approves or declines it, marks the piece received, chooses whether it goes
back on sale, and refunds an amount it sets, so a deduction such as return
postage is the store's call, not the code's.

Reviews are restricted to the person a piece was delivered to. On a catalogue
that is almost entirely one-of-one there is only ever one buyer, so "someone who
owns this" is the only voice that can say anything the product page does not
already say.

**Your data.** `/account#your-data` offers a JSON download of everything held
against the account and self-service deletion (retype the email). Orders are
kept for accounting and detached from the account; open orders or returns block
deletion. The newsletter has a one-click signed unsubscribe, and
`/admin/newsletter` exports subscribers as CSV with a personal unsubscribe link
per row. This site sends no newsletter itself; whatever the store sends from that
list must include the link.

**No email address appears in a URL** on the new guest-tracking form. The confirmation page entitles the
browser with a short-lived httpOnly cookie (`src/lib/order-access.ts`), and a
signed-in owner is recognised by session on the tracking page. Putting the
address in a query string would leak it into browser history, into access logs,
and into the `Referer` of every outbound link on the page — and that address is
exactly what stops an order number alone from exposing a home address and a
phone number.

---

## A note on the content

This site makes a specific factual claim on every page — that the work is drawn freehand with natural dyes, and is not the block-printed or screen-printed cloth that the word "Kalamkari" usually now refers to. The copy is written to be defensible: the 23 steps describe real operations with real materials in the right order, the dye index names actual sources, and `/journal` includes a guide to telling hand-painted work from a print that would embarrass the store if the work did not hold up.

Keep it that way when you edit it. In particular: **do not describe a feature
the site does not have.** A design editor was once promised in four places —
the home page, the nav hint, a chat assistant's knowledge base and a route
suppression list — and never existed. The copy now describes only what is built. The chat assistant itself has since
been removed; its answers now live in `src/content/faq.ts`.
