# Launch checklist

Everything the code can do has been done and tested. What is left is outside the
repository. Each line says **what was verified here and how**, and what **only you
can do**. Nothing below is marked done unless a command in this repository showed it.

Legend: **Verified** = a command or test run in this repository proved it.
**External** = needs an account, a person or a real service.

---

## 1. Photography

The catalogue ships with placeholder images. Real photographs go in through the admin.

| Item | Detail |
| --- | --- |
| Owner | The store |
| How | Sign in as the admin, open **/admin/products**, choose a piece, **Add photographs**. |
| Limits | JPEG, PNG or WebP only, checked by file contents, not by name; 4 MB per file and at most 8 per piece (4 MB is under Vercel's 4.5 MB body cap); SVG, GIF and HTML are refused. |
| Alt text | Describe what the photograph shows (the cloth, the border, the motif), not "image of saree". Empty falls back to a default. |
| Order | The first photograph is the one on cards, the shop and search results. Reorder in the same screen. |
| A piece cannot go live without one | Enforced in the form and in `setProductStatus`. |
| Verified here | Upload of a real JPEG and PNG, refusal of HTML named `.jpg`, an SVG and a 6 MB file, serving with an ETag and a `304`, reorder, publish, appearance on the shop, search and sitemap, archive (`npm run test:e2e`, admin spec). Both formats render through `next/image`. |
| Done when | Every piece you intend to sell shows your own photographs, and the placeholder `/images/products/*` entries are gone from the catalogue. |

Pieces are archived, never deleted: carts, wishlists, reviews and orders reference them.

---

## 2. Domain

| # | Step | Verify afterwards |
| --- | --- | --- |
| 1 | Add the domain in Vercel and set DNS. Redirect `www` to the apex (or the reverse) in one place. | `curl -I` both forms: one `308` to the other, then `200`. |
| 2 | Set `NEXT_PUBLIC_SITE_URL=https://your-domain` (Production). Redeploy: it is a build-time value. | `/sitemap.xml` and every `<link rel="canonical">` use the domain, never `localhost`. |
| 3 | `NEXTAUTH_URL` is optional. If set it must be the public origin. | Sign-in link in the email points at the domain. |
| 4 | Google sign-in (optional): add `https://your-domain/api/auth/callback/google` as an authorised redirect URI. | Sign in with a verified Google address. Unverified addresses are refused by design. |
| 5 | Mail sender: set the `EMAIL_SERVER_*` variables and `EMAIL_FROM` on a domain you control; publish **SPF, DKIM and DMARC** for it. | Send a sign-in link to an external mailbox; read the headers for `spf=pass dkim=pass dmarc=pass`. |
| 6 | Razorpay: add the domain to the account's allowed origins if the dashboard asks for it. | Test-mode checkout opens from the live domain. |
| 7 | HSTS is sent only when `VERCEL_ENV=production`, with no `includeSubDomains` or `preload`. Add those only once the domain is final. | `curl -I https://your-domain/` shows `Strict-Transport-Security`. |
| 8 | Search Console: verify the domain, submit `/sitemap.xml`. | Coverage shows product pages indexed; `/admin`, `/account`, `/api`, `/cart`, `/checkout` are not. |

**Verified here:** production configuration safeguards (`scripts/build/check-env.ts`): a weak
`AUTH_SECRET`, a `localhost` site URL, a local database URL, a half-configured Razorpay or mail
block each fail the build with the variable named and no value printed, and a CI-style build
passes (`VERCEL_ENV` unset). A fully valid production environment passes.
**External:** everything in the table above; none of it can be exercised without the domain.

Never set the `EMAIL_SERVER_*` variables, or live Razorpay keys, on the Vercel **Preview**
environment, and give Preview its own database. See `docs/deployment.md`.

---

## 3. Payments (Razorpay)

Online payment switches itself off when any of the three Razorpay variables is missing, and the
store runs on cash on delivery. Nothing here can be proven without a Razorpay account.

| # | Step | Verify |
| --- | --- | --- |
| 1 | Complete Razorpay KYC and activate the account. | Dashboard shows the account active. |
| 2 | In **test mode**, set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` on a test deployment. | The "Pay online" option appears at checkout. |
| 3 | Register the webhook `https://your-domain/api/razorpay/webhook` with events `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`. | Dashboard shows `200` for a test delivery; the server logs `webhook.received`. |
| 4 | Pay a test order with a test card. | Order becomes CONFIRMED once; one receipt email; stock decremented. |
| 5 | **Refund drill:** from the order page start a refund through Razorpay. | Refund row `PENDING`, then `PROCESSED` after the webhook; order shows Refunded only then. |
| 6 | **CSP drill:** open the Razorpay checkout with the browser console open. | No `[Report Only]` violation for Razorpay hosts. Add any host it reports (images, frames, fonts) to the policy **before** enforcing it. |
| 7 | Switch to live keys on Production. Place one small real order, then refund it. | Real money moved and returned; both emails received. |

**Verified here (mocked Razorpay, real PostgreSQL):** a forged signature, a wrong amount, a wrong
currency, a payment that is only authorised, a payment for another Razorpay order, a cancelled
order, a replayed delivery, six identical deliveries at once, a cancel racing a payment, refund
success, failure, unknown outcome, duplicate click, over-refund, and a manual refund
(`npm run test:integration`, 319 tests).
**Not verifiable here:** that Razorpay's real API and dashboard behave as the mocks assume, and the
checkout modal under a real CSP.

---

## 4. Other items that need a person

| Item | Owner | How | Done when |
| --- | --- | --- | --- |
| **Seller and grievance details** | Store | Fill `site.business` in `src/content/site.ts`: `legalName`, `registeredAddress`, `gstin`, `grievanceOfficer`, `grievanceContact`, `grievanceResponse`. They are empty on purpose and render nowhere until set. Do not paste a plausible value. **The production deployment now refuses to start until `registeredAddress`, `grievanceOfficer` and `grievanceContact` are filled.** | The Terms page shows a "Seller and grievance" section with real details. |
| **Phone and WhatsApp** | Store | Set `site.contact.phone` and `site.contact.whatsapp`. The contact email is already set. | Contact page and the floating WhatsApp button (on `/journal`, `/contact`, `/custom`) appear. Until then they render as nothing, not as a dead link. |
| **Cash-on-delivery cap** | Store | Set `codMaxTotalPaise` in `src/content/policy.ts` (integer **paise**; `null` = no limit). The server enforces it; the form only hides the option. | The number is chosen and COD is refused above it. |
| **Return window** | Store | `returnWindowDays` is **7**, kept from the shipping page. Confirm or change it in `src/content/policy.ts`; the shipping page and the rule read the same number. | The store has confirmed the number. |
| **FAQ drafts** | The family | None outstanding: no entry in `src/content/faq.ts` carries `draft: true` (the four household questions were answered by the store on 2026-08-14). A new unanswered question goes in with `draft: true` and renders nowhere until it has an answer. | Nothing to do. |
| **Neon restore window** | Store | In the Neon console confirm the point-in-time-restore window for your plan; record it in `docs/runbook-backup-restore.md`. | A number is written down. |
| **Backup drill** | Store / developer | Install the PostgreSQL 18+ client tools, run `npm run ops:backup-drill` locally (expect `DRILL PASSED`), then follow `docs/runbook-backup-restore.md` once against a scratch Neon branch. | Every table matches in count and content. |
| **Error and uptime alerts** | Store | Point an uptime monitor at `GET /api/health` (`200 {"ok":true}`); search logs for `level:error`, `webhook.signature_invalid`, `refund.outcome_unknown`, `payment.late_for_cancelled_order`; set `STORE_NOTIFICATION_EMAIL`. | A test failure reaches a person. |
| **Rate limiting at scale** | Store | Add the Upstash variables. **Now required**: the production build fails without them. | `UPSTASH_REDIS_REST_*` set on Production. |
| **Mail** | Store | Choose an SMTP provider, verify the sending domain, set `EMAIL_SERVER_*` and `EMAIL_FROM`. **Now required** for production. | A magic link and an order receipt arrive at a real inbox. |
| **Unpaid-order release** | Store / developer | With Razorpay on, set `CRON_SECRET` (32+ chars) on Production. Confirm the Vercel plan: Hobby allows a daily cron only, so change the schedule in `vercel.json` to daily there. Confirm or change the 60-minute hold (`unpaidOrderHoldMinutes`). | The Vercel Cron log shows `/api/cron/expire-orders` returning 200. |
| **COD open-order cap** | Store | Confirm or change `codMaxOpenOrdersPerContact` (3, per email) and set `codMaxTotalPaise` if wanted, in `src/content/policy.ts`. | A fourth open COD order under one email is refused with a message. |
| **Error alerts (optional)** | Store / developer | Set `ERROR_WEBHOOK_URL` (https chat webhook) on Production if alerts are wanted; it is a secret. | A deliberate test error posts one redacted line. |
| **Database checks** | Developer | Migration `20261129120000_order_status_checks` adds `NOT VALID` CHECK constraints. After inspecting production rows, run `ALTER TABLE ... VALIDATE CONSTRAINT` for each. | `VALIDATE` succeeds. |
| **Guest self-service** | Developer | Test-mode: a guest looks up an order and cancels it (before production) and opens a return (after delivery) from `/orders/track`. | Order event and stock restored; return row created. |
| **AI chat answers** | Store owner decides | Off by default. To switch on: `NEXT_PUBLIC_ASSISTANT_AI=1`, `ANTHROPIC_API_KEY`, and a daily cap `ASSISTANT_DAILY_LIMIT` the store is willing to pay for; review the privacy page's Anthropic line. | The owner has approved the cap and the disclosure. |
| **Screen-reader pass** | A person | NVDA (Windows) or VoiceOver (macOS/iOS): home, a product page, the bag drawer, checkout, the account page and the sign-in page. | No unlabeled control, announced focus, sensible reading order. Automated tools cannot do this. |
| **Legal review** | A qualified person | Terms, Privacy, Shipping and Returns. They state only what the code does, but are not legal advice. | Signed off. |
| **CSP reports reach the log** | Developer | On the live site, in ordinary desktop Chrome, trigger a violation (paste `new Image().src='https://example.invalid/x.png'` into the console) and look for a `csp.violation` line in the Vercel logs within a few minutes. The endpoint is proven with synthetic reports (204, logged, query strings dropped, 8 kB cap); the headless Chromium used for the test suite never delivered a real one, so delivery from a real browser is unverified. | The log line appears. |
| **CSP enforcement** | Store owner decides; developer implements | **The policy stays report-only until the store owner explicitly approves enforcement**, and only after a successful Razorpay test-mode checkout (step 3.6) and a review of the CSP violation reports. Without that approval, do not change anything. Once approved, change the header in `next.config.mjs` from `Content-Security-Policy-Report-Only` to `Content-Security-Policy` in its own change. The policy still allows inline scripts, so the gain is limits on framing, forms, objects and outbound connections, not XSS script blocking. | A run of `npm run test:e2e` and a test-mode payment both show no violations after the change. |
| **Admin account** | Store | Seed the reference data once, locally, with a real `SEED_ADMIN_EMAIL` (`npm run db:seed:reference`). Never set that variable on Vercel. | You can sign in to `/admin` by email link. |

---

## What was verified here, and the commands

| Check | Command | Result |
| --- | --- | --- |
| Types, lint | `npm run typecheck`, `npm run lint` | clean |
| Unit tests | `npm test` | all pass |
| Integration tests (own throwaway PostgreSQL) | `npm run test:integration` | all pass |
| Colour contrast and dye ink | `npm run audit:contrast`, `npm run audit:ink` | pass |
| Production build | `npm run build` | succeeds |
| Purchase smoke test | `npm run smoke` | all checks pass |
| Layout at six widths | `npm run audit:layout` | clean |
| End-to-end, real browser, own database | `npm run test:e2e` | all specs pass |
| Dependencies | `npm audit --omit=dev` | 0 vulnerabilities |

CI runs the same list. The workflow could be validated as YAML here but not executed; its first
real run will be the first push.
