# Deploying this site

No Docker, anywhere — not in production and not on your own machine. The stack
is a single Next.js 15 application plus a managed PostgreSQL database, and both
halves have a native, free path.

For what the code does and why, see `README.md` and `CLAUDE.md`. This file is
only about getting it running on a host.

---

## The shape of the deployment

**One web service, one database. That is all.**

There is no separate backend to deploy. The "API" is Next route handlers and
server actions running inside the same process as the pages, so there is no
second service, no CORS configuration and no reverse proxy to write. Do not
split this into frontend/backend services — there is nothing to put in the
second one.

It is also **not a static site**. `next export` / "static site" hosting cannot
run it: checkout, sign-in, the admin area, the Razorpay webhook and the
enquiry forms are all server code, and the catalogue is read from Postgres at build
and request time. The correct product on any host is a **Node web service**.

| Piece | What it needs | Free option used here |
| --- | --- | --- |
| The app | Node 24, a long-lived HTTP server or serverless functions | **Vercel** (or Render) |
| The database | PostgreSQL 14+, reachable over TLS | **Neon** |
| Everything else | nothing — no S3, no Redis, no queue | — |

Commission reference images are stored as bytes in Postgres on purpose, so
there is no file host to provision and nothing on disk to persist. Both hosts
below have an ephemeral filesystem, and that is fine.

---

## Which host

**Use Vercel** unless the store takes real money. It is the native target for
Next.js: server actions, streaming, ISR, the image optimiser and middleware all
work without configuration, and there is no cold-start problem.

**One caveat you should decide on before you start.** Vercel's free *Hobby*
plan is for personal, non-commercial projects — a portfolio, a demo, a
launch-preview of the store. Vercel's terms treat a site that takes payments or
otherwise earns money as commercial use, which requires Pro (currently
$20/month). So:

- **Showcase, demo, portfolio, staging — no live payments.** → Vercel Hobby.
  Free, and the best fit technically.
- **A real shop taking real orders.** → Vercel Pro, or the Render path below.

**Render's** free tier permits commercial use, but a free Render web service
**spins down after 15 minutes without traffic** and takes about a minute to
come back. For a store that means the first visitor after a quiet spell waits a
minute, and — worse — a Razorpay webhook can time out against a sleeping
service. Orders still confirm through the browser callback, but you lose the
authoritative confirmation path. Render's own answer to cold starts is a paid
instance ($7/month), and that is the honest cost of a commercially-licensed,
always-on host.

Whichever you pick, **the database goes on Neon, not on the host.** Render's
free PostgreSQL expires 30 days after creation and takes your catalogue with
it. Neon's free tier has no such expiry.

---

## Step 1 — The database (Neon)

This also replaces the local Docker Postgres container, so you can remove that
container and never think about it again.

1. Sign up at <https://neon.tech> (GitHub login is fine).
2. **Create a project.** Name it `kalamkari`. Pick the region closest to where
   your app will run — not to where you live. Latency between the app and the
   database is paid on every query; latency to your laptop is paid once.
   - Vercel Hobby serves functions from one region, `iad1` (Washington) by
     default → choose Neon's **AWS us-east-1**.
   - If you set the Vercel function region to Mumbai/Singapore, or deploy to
     Render in Singapore, choose Neon's **ap-southeast-1** instead.
3. On the project dashboard click **Connect**, and choose **Prisma** in the
   framework dropdown if offered. Neon then shows both strings you need.
4. With **Connection pooling ON**, copy the string — its host contains
   `-pooler`. This is `DATABASE_URL`.
5. Toggle **Connection pooling OFF** and copy again — same host without
   `-pooler`. This is `DIRECT_DATABASE_URL`.
6. Keep `?sslmode=require` on both. Neon refuses unencrypted connections.

Getting these two the wrong way round fails in opposite directions: connection
exhaustion under traffic one way, a migration that hangs forever the other.

**A second branch for local development.** In Neon, **Branches → New branch**
off `main`, call it `dev`, and take its two connection strings the same way.
Put those in your local `.env`. You now develop against a real, isolated
Postgres with no container running, and production data is never at risk. (A
branch is a copy-on-write clone, so it costs almost nothing.)

---

## Step 2 — Prepare the repository (once, locally)

```bash
cp .env.example .env          # then fill in the Neon `dev` branch URLs
npx auth secret               # writes AUTH_SECRET into .env
npm install
npm run setup                 # prisma generate + migrate deploy + seed
npm run build                 # must pass before you deploy anything
```

`npm run build` is the same command the host will run:
`prisma generate → prisma migrate deploy → next build → snapshot-actions`.
Migrations are therefore applied automatically on every deploy and there is no
separate migrate step to configure anywhere.

Push to GitHub — both hosts deploy from a Git repository, not from your disk.
Check that `.env` is *not* in the push (`git status` should never list it;
`.gitignore` already covers it).

---

## Step 3 — Deploy to Vercel

1. <https://vercel.com> → **Add New… → Project** → import the repository.
2. **Framework Preset: Next.js** (detected automatically).
3. Leave the build settings alone. For the record, the correct values are:

   | Setting | Value | Note |
   | --- | --- | --- |
   | Build Command | `npm run build` | the default; already does migrations |
   | Output Directory | *(leave empty)* | Vercel manages `.next` itself — do **not** type `.next`, `out` or `dist` |
   | Install Command | `npm install` | `.npmrc` supplies `legacy-peer-deps` |
   | Root Directory | *(leave empty)* | the app is at the repo root |
   | Node.js Version | 24.x | `engines.node` already pins this and overrides the setting |

4. **Do not deploy yet** — open **Environment Variables** first and add the
   variables from Step 4. A first deploy without them fails during
   `prisma migrate deploy`, which is confusing but harmless.
5. Deploy. Then **Settings → Domains** to attach a custom domain, and come back
   to update `NEXT_PUBLIC_SITE_URL` and `NEXTAUTH_URL` to it (and redeploy —
   see the pitfalls).

No `vercel.json` is needed and none exists in this repository.

### Environment variables on Vercel

**Settings → Environment Variables.** Each variable has checkboxes for
Production / Preview / Development — tick **Production** for everything below.
Values are encrypted and cannot be read back, so keep your own copy.

Required — the **production** build fails, naming the variable, without these
(`scripts/build/check-env.ts` runs first in `npm run build`, and `src/instrumentation.ts`
checks again when the server starts):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the Neon **pooled** string (`-pooler` in the host); not a local address |
| `DIRECT_DATABASE_URL` | the Neon **direct** string |
| `AUTH_SECRET` | a fresh `npx auth secret`, at least 32 characters — not your local one |
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com` — `https://`, never localhost |
| `EMAIL_SERVER_HOST`, `EMAIL_SERVER_USER`, `EMAIL_SERVER_PASSWORD`, `EMAIL_FROM` | your SMTP provider. Without mail nobody (the admin included) can sign in by email link, customers get no receipts and the store is not told about orders |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | an Upstash Redis database. Without it every rate limit is per serverless instance |
| `CRON_SECRET` | **only once Razorpay is configured**: `openssl rand -hex 32` (32+ characters). Vercel Cron sends it to `/api/cron/expire-orders`, which releases unpaid online orders (see below) |

The production deployment also refuses to start until the store's seller and
grievance details are filled in `src/content/site.ts` (`site.business`:
`registeredAddress`, `grievanceOfficer`, `grievanceContact`). These are the
store's own facts and are never filled in by the code.

`NEXTAUTH_URL` is **not required** (sign-in trusts the request host), but if you
set it, it must be the public origin: a localhost value fails the check.

These checks apply only when `VERCEL_ENV=production`. Previews, CI and local
builds are not affected, because they also run with `NODE_ENV=production` and
CI deliberately builds with throwaway values.

The check also fails the build for a half-configured integration: Razorpay with
some but not all of its three variables, `EMAIL_SERVER_HOST` without its user,
password and `EMAIL_FROM`, or `NEXT_PUBLIC_ASSISTANT_AI=1` without
`ANTHROPIC_API_KEY` and a positive `ASSISTANT_DAILY_LIMIT`.

**Pre-launch mode.** While `site.prelaunch` in `src/content/site.ts` is `true`,
a missing or localhost site URL, missing mail or Upstash settings and empty
`site.business` details only print a warning. Set it to `false` before taking
real orders.

**Releasing unpaid online orders.** Checkout takes a piece off sale when an
online order is placed. `vercel.json` schedules `/api/cron/expire-orders` daily at
00:00 UTC (`"0 0 * * *"`), because the store's Vercel account is on the Hobby plan;
it cancels (and restocks) online orders still unpaid after
`unpaidOrderHoldMinutes` (60, `src/content/policy.ts`), but only after Razorpay
confirms no payment for that order is captured, authorised or pending. Any
unclear answer keeps the order. **Vercel's Hobby plan runs cron jobs at most once
a day** and rejects any deploy with a more frequent schedule, so an abandoned
order can hold its piece for up to a day. On a Pro plan it can go back to hourly
(`"17 * * * *"`).

Optional — each feature switches off cleanly when the value is absent, so add
them when you are ready:

| Feature | Variables |
| --- | --- |
| Google sign-in | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` |
| Mail port and store inbox | `EMAIL_SERVER_PORT`, `STORE_NOTIFICATION_EMAIL` |
| Online payment | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (**all three**; without the webhook secret online payment is switched off, and a partial set fails the production build) |
| Proxy depth for rate limiting | `TRUSTED_PROXY_HOPS` |
| AI answers in the chat assistant (paid, sends visitor messages to Anthropic) | `NEXT_PUBLIC_ASSISTANT_AI=1`, `ANTHROPIC_API_KEY`, `ASSISTANT_DAILY_LIMIT` (all required together), optionally `ASSISTANT_MODEL`. Without them the assistant answers from the store's written notes. The privacy page names Anthropic only when it is on. Build-time switch: redeploy after changing it |
| Web analytics (cookieless) | `NEXT_PUBLIC_ANALYTICS=1`, plus Web Analytics enabled in the Vercel project. Build-time variable: redeploy after changing it. |

**Security headers.** HSTS (`max-age` about six months, no subdomains, no preload) is
sent only by the live production deployment, decided at build from `VERCEL_ENV`; add
`includeSubDomains`/`preload` only once the final domain is fixed. The CSP is still
report-only: violations are logged as `csp.violation` at `/api/csp-report`, and it is
enforced only after the end-to-end run shows none.

Never add `SEED_ADMIN_EMAIL` here — seeding is a local operation, on purpose.

**Preview deployments.** Anything you push to a non-production branch builds
with the Preview environment, and that build runs `prisma migrate deploy`
against whatever database it is given. If you only ever push to `master` this
never comes up. If you do use branches:

- Give Preview its own database — a Neon branch with its own `DATABASE_URL` /
  `DIRECT_DATABASE_URL`. Never let a preview point at production.
- **Do not set the `EMAIL_SERVER_*` variables on Preview.** A preview build runs
  with `NODE_ENV=production`, which is the condition the old rule used to decide
  whether to send mail. The store's own mail (orders, enquiries, commissions)
  now also requires `VERCEL_ENV=production`, so a preview never delivers it —
  but sign-in links are sent by Auth.js's provider and go to whatever address
  is typed whenever SMTP is configured, so leave SMTP off Preview anyway.
- Use Razorpay **test** keys on Preview, never live ones.

### Where the logs and alerts come from

Every server-side event is one JSON line with a `level` and an `event`
(`src/lib/log.ts`). In Vercel, **Logs** can filter on them; point a log drain or
alert at:

| Search | Means |
| --- | --- |
| `level:error` | something that needs a person: failed payment recording, a rejected webhook, a failed mail, an unhandled error |
| `event:webhook.signature_invalid` | Razorpay deliveries are being refused — almost always a wrong `RAZORPAY_WEBHOOK_SECRET` |
| `event:webhook.handler_failed` | a real payment could not be recorded; Razorpay will retry, but look |
| `event:payment.late_for_cancelled_order` | a customer paid for an order that had been cancelled — refund by hand |
| `event:error.unhandled` | a server or browser error; `digest` matches the code shown on the error page |
| `event:rate_limit.degraded` | Upstash is missing or unreachable, so limits are per-instance |

No email address, phone number, address, token or secret is ever written to a
log line; order numbers and internal ids are.

### Uptime check

`GET /api/health` returns `200 {"ok":true}` when the app is up and Postgres
answers, and `503 {"ok":false}` otherwise. It carries no other information and
is never cached. Point an uptime monitor (UptimeRobot, Better Stack, Vercel's
own checks) at `https://<your-domain>/api/health` every minute or five, and
alert on anything other than 200. This is **external configuration**: nothing in
the repository can create the monitor.

### Backups

Neon keeps a point-in-time history whose length depends on the plan, and that
number is not visible from this repository. Confirm it in the Neon console, and
read `docs/runbook-backup-restore.md` for how to take your own dump and how to
restore.

---

## Step 4 — Seed the reference data, once

The build deliberately never seeds — a build that re-seeds is a build that can
overwrite live data. Run it yourself, from your machine, against the
**direct** URL, once:

```bash
DATABASE_URL="<production-direct-url>" \
DIRECT_DATABASE_URL="<production-direct-url>" \
SEED_ADMIN_EMAIL="you@your-domain.com" \
npm run db:seed:reference
```

On PowerShell:

```powershell
$env:DATABASE_URL="<production-direct-url>"
$env:DIRECT_DATABASE_URL="<production-direct-url>"
$env:SEED_ADMIN_EMAIL="you@your-domain.com"
npm run db:seed:reference
```

**`db:seed:reference`, not `db:seed`.** The reference seed creates the
categories, fabrics, motifs, the eight dyes, the journal entries and the admin
account, and **no products**. It only adds what is missing — running it twice
changes nothing, and it never edits or deletes an existing row. It refuses to run
without a real `SEED_ADMIN_EMAIL` (not blank, not `@example.com`).

`npm run db:seed` is the development seed: it **wipes** orders, products, carts
and reviews first and then loads the 43 sample pieces with placeholder images.
It now refuses to run against any host that is not local. Do not point it at a
real database (setting `SEED_ALLOW_REMOTE_RESET=1` overrides that for a
disposable remote database, and nothing else).

The catalogue itself is added afterwards, in the admin: **`/admin/products/new`**.
A new piece is created as a draft; it can go live once it has at least one
photograph. Photographs are stored in the database (no object-storage account or
variable is needed) and served from `/media/product/<id>`.

Photograph limits: JPEG, PNG or WebP only (checked by content, not by file name
or the browser's claim), at most 4 MB each (Vercel rejects request bodies over
4.5 MB), at most 8 per piece, at most 12 000 px on a side. Compress a phone photo
before uploading if it is larger. Pieces seeded with `/images/...` paths keep
working; a piece can mix both kinds.

A piece is archived, never deleted: carts, wishlists, reviews and past orders
refer to it. A photograph that a past order recorded cannot be removed.

`SEED_ADMIN_EMAIL` becomes the only admin account. Sign in at `/signin` with
that address to reach `/admin`; with SMTP configured the magic link arrives by
email, so use an address you can actually receive at.

---

## Step 5 — Verify the deployment

The full list of what is still outside the code (photography, the domain, payment activation, the store's own details) is `docs/launch-checklist.md`, with how to verify each item.

Work down this list; each line tells you which piece is wrong when it fails.

| Check | What a failure means |
| --- | --- |
| Build log shows `prisma migrate deploy` applying migrations | DB variables are right |
| Build log ends with `snapshotted N server action ids` | the build completed fully |
| `/` renders | the app is up |
| `/shop` lists products | `DATABASE_URL` is good **and** the seed ran. An error boundary on every product page is almost always the database, not the code |
| `/api/health` returns `{"ok":true}` | the app can reach the database |
| `/api/search?q=ramayana` returns results | case-insensitive search works (an empty-but-valid response is the classic regression) |
| `/signin` sends a magic link by email, not to the console | SMTP is configured |
| Google button appears and returns to *your* domain | OAuth origins and redirect URIs are registered |
| `POST /api/razorpay/webhook` returns 401 without a signature | correct — that is the endpoint refusing an unsigned request |
| Razorpay dashboard → Webhooks shows 200s for a test delivery | the webhook secret matches |
| View source on a product page: canonical URL is your domain | `NEXT_PUBLIC_SITE_URL` was set *before* the build |

---

## The Render path (if you need a commercially-licensed free tier)

Same repository, same build, one service. Database still on Neon.

1. <https://dashboard.render.com> → **New + → Web Service** → connect the repo.
2. Branch `master`. **Runtime: Node.** Root Directory blank. Region: the same
   one you chose for Neon.
3. **Build Command:** `npm ci && npm run build`
4. **Start Command:** `npm start`
   (`next start` binds to Render's injected `PORT` automatically. If a health
   check ever fails on port binding, use `npm start -- -p $PORT`.)
5. There is **no publish/output directory** to set — that field belongs to
   Render's *Static Site* type, which cannot run this app. If you see it, you
   created the wrong service type.
6. Instance type: Free to try it, but see the spin-down warning above.
7. **Environment** (left menu) → add the same variables as the Vercel table.
   Render exposes them to both build and runtime, so there is no build/runtime
   split to configure. Two differences from Vercel:
   - `NEXT_PUBLIC_SITE_URL` is **mandatory** here. Vercel injects a fallback
     deployment URL; Render does not, so an unset value publishes
     `http://localhost:3000` into every canonical tag, OG image and sitemap
     entry on the live site. Nothing errors — the damage lands in Google.
   - Set both URL variables to `https://your-service.onrender.com` until you
     attach a custom domain.
8. Deploy, then seed once (Step 4) and verify (Step 5).
9. Point the Razorpay webhook at
   `https://your-service.onrender.com/api/razorpay/webhook` and subscribe it to
   **`payment.captured`, `payment.failed`, `refund.processed` and
   `refund.failed`**. Without the two refund events a refund stays "pending" in
   the admin until someone checks it by hand.

Render honours `engines.node` (`24.x`), so no `NODE_VERSION` variable is
needed.

---

## Pitfalls

Ordered roughly by how often they bite.

**`Environment variable not found: DIRECT_DATABASE_URL` during the build.**
The build runs migrations, so this variable is needed at *build* time, not just
at runtime. It is the single most common failed first deploy.

**A `NEXT_PUBLIC_*` change appears to do nothing.** Those values are compiled
into the JavaScript bundle by `next build`. Changing one requires a **new
build** — a Vercel redeploy, or on Render *Manual Deploy → Clear build cache &
deploy*. A restart is not enough.

**Environment changes don't apply to an existing deployment.** On Vercel,
adding a variable does not retro-fit the running build; redeploy. This catches
people who add `NEXT_PUBLIC_SITE_URL` after attaching a domain and see
`vercel.app` URLs persist.

**Pointing `DATABASE_URL` at the unpooled host.** Every serverless invocation
is its own process with its own connection. Without the pooler you will exhaust
Postgres' connection limit under any real traffic, and it will look like random
500s rather than a configuration mistake.

**`NEXTAUTH_URL` left at localhost in production.** Every sign-in link and
OAuth callback then points at the visitor's own machine. A *wrong* value here
is worse than an absent one — `trustHost: true` derives a correct origin from
the request when it is blank.

**Google `redirect_uri_mismatch`.** Google matches redirect URIs exactly, per
origin. Register `<origin>/api/auth/callback/google` for every origin you
serve: localhost, the platform domain, and the custom domain. Vercel preview
deployments get a new hostname each time, which Google cannot wildcard —
accept that Google sign-in works on Production only, or add a stable branch
alias and register that.

**Seeding from the pooled URL, or seeding on every build.** Seed through the
direct URL, by hand, once. Never add the seed to the build command.

**Render free tier cold starts.** Fifteen minutes idle → spun down → about a
minute to answer. Do not paper over this with an external pinger: it burns your
750 free instance-hours and Render's terms are explicit that the fix is a paid
instance. If the store is live, pay for the instance.

**Render free PostgreSQL expires after 30 days.** Do not host the database
there, even briefly. Neon has no expiry.

**Neon's free compute suspends after a few minutes idle.** It resumes in well
under a second on the next query, so this is usually invisible, but it is why
the very first request after a quiet night can feel a beat slow.

**Rate limits that only work per instance.** Without `UPSTASH_REDIS_REST_URL`
and `UPSTASH_REDIS_REST_TOKEN`, every serverless instance counts on its own, so
a caller spread across instances gets several allowances. Create a free Redis
database at console.upstash.com, copy its REST URL and token into Vercel, and
redeploy. The log line `per-instance limiter` tells you which mode you are in.
If Upstash is down the site falls back to the per-instance counters — it does
not stop selling and it does not let everything through.

**Every visitor sharing one rate-limit bucket.** The caller's address is read
from `X-Forwarded-For`, counted from the right by `TRUSTED_PROXY_HOPS` (default
1, correct for Vercel). If you put another proxy in front, such as Cloudflare,
set it to 2; setting `0` ignores the header entirely and puts everyone in one
bucket.

**Online payment missing at checkout after upgrading.** It now requires
`RAZORPAY_WEBHOOK_SECRET` as well as the key pair. A store that had keys but no
webhook secret silently stops offering online payment (Cash on Delivery is
unaffected) and logs which variable is missing.

**Refunds: what has to be true, and how to check it before going live.**
Refunds go through Razorpay's refund API, which this repository has only ever
exercised against a fake. Before live keys are switched on, in **test mode**:
take a test payment, refund it from `/admin/orders/<number>` for part of the
amount, then the rest, and confirm each moves from *On its way* to *Refunded*
once Razorpay's webhook arrives (Razorpay dashboard → Webhooks shows the
`refund.processed` delivery as 200). Also refund one from the Razorpay dashboard
by hand and confirm it appears on the order. Two details are taken from
Razorpay's documentation, not from a live call, and are worth checking in that
run: the `X-Refund-Idempotency` header, and that the refund's `notes` come back
on the webhook.

**Two store decisions are deliberately left unset.** `site.checkout.codMaxTotal`
(in `src/content/site.ts`) is the largest order, in paise, that may be paid for
on delivery; with no value there is no limit. `returnWindowDays` in `content/policy.ts`
is 7, which is what the shipping page has always said; the page, the return
form and the check all read that one number.

**A payment arrives for an order that was already cancelled.** The order stays
cancelled, its payment status becomes `LATE_PAID`, and the store inbox gets a
"Refund needed" email. Nothing refunds automatically: issue the refund in the
Razorpay dashboard. Likewise, cancelling an order that was paid marks it
`REFUND_PENDING`, never `REFUNDED`.

**Deploying the app and the database in different regions.** Every query pays
the round trip, on a site that makes several per page. Match them.

**Treating a build failure as a code failure.** This build reads the database
(it pre-renders product, collection and journal pages from it). If the database
is unreachable, the *build* fails, in files that are perfectly correct.

---

## Routine maintenance

| Task | Command / action |
| --- | --- |
| Ship a change | push to `master` — migrations run automatically |
| Add a schema change | `npm run db:migrate` locally, commit the migration, push |
| Add a product | `/admin/products/new` — draft first, upload photographs, then set it live |
| Take or restore a backup | `docs/runbook-backup-restore.md` |
| Rotate a secret | change it in the host's environment, then redeploy |
| Check before pushing | `npm run typecheck && npm run lint && npm test && npm run build`, then `npm start` + `npm run smoke` + `npm run audit:layout` |

---

## Sources

- [Vercel — supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel — Hobby plan](https://vercel.com/docs/plans/hobby) and [Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
- [Render — deploy for free (spin-down, 750 instance hours, free database expiry)](https://render.com/docs/free)
