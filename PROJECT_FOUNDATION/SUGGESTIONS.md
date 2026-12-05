# Suggestions

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named tech lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a suggestion is accepted, rejected or done. IDs are never reused.
Related: [PROJECT_TRACKER](PROJECT_TRACKER.md) · [PROJECT_ANALYSIS](PROJECT_ANALYSIS.md) · [labels](README.md#evidence-and-status-labels)

This is the only register of recommendations. All are **Proposed**. None has been applied. Applying any needs its own approval. Every acceptance criterion and expected result below is **UNVERIFIED**: nothing has been run.

## Priorities and order

| Priority | Meaning |
|---|---|
| P0 | Confirmed active harm (none found in what was read) |
| P1 | Foundations: protect the work, prove the tree, recover data, clear launch blockers |
| P2 | Defects and proofs to settle before trading |
| P3 | Improvements |

Execution order follows dependencies, not number: SUG-001 → SUG-005 → SUG-002 → SUG-003 (may run alongside) → the P2 items, SUG-006 first and SUG-010 last → SUG-004 completes last because it ends pre-launch mode. SUG-006 stays P2: it comes after the P1 work it depends on.

| ID | Priority | Title | Effort |
|---|---|---|---|
| SUG-001 | P1 | Secure the uncommitted work safely | S |
| SUG-002 | P1 | Reconcile `main` and `master` | S |
| SUG-003 | P1 | Prove backups can be restored | M |
| SUG-004 | P1 | Complete launch prerequisites | L |
| SUG-005 | P1 | Run the full quality gate in isolation | M |
| SUG-006 | P2 | Guard the quick stock edit against a concurrent sale | S |
| SUG-007 | P2 | Bring README and deployment guide up to date | S |
| SUG-008 | P2 | Make enquiry retention match the privacy page | M |
| SUG-009 | P2 | Shorten the hold on unpaid online orders | S |
| SUG-010 | P2 | Prove payments and refunds against Razorpay test mode | M |
| SUG-011 | P3 | Make the open cash-on-delivery cap race-free | S |
| SUG-012 | P3 | Add timeouts to two Razorpay calls | S |
| SUG-013 | P3 | Validate inputs in two admin actions | S |
| SUG-014 | P3 | Flag money owed when a partly refunded order is cancelled | S |
| SUG-015 | P3 | Revalidate the catalogue on every restock path | S |
| SUG-016 | P3 | Define pruning for growing tables | M |
| SUG-017 | P3 | Validate and de-duplicate check constraints | S |
| SUG-018 | P3 | Decide on newsletter confirmation | M |
| SUG-019 | P3 | Plan CSP enforcement | M |
| SUG-020 | P3 | Track the beta auth dependency and audit packages | S |
| SUG-021 | P3 | Reduce oversized and unused modules | M |
| SUG-022 | P3 | Make CI build the way deployment builds | S |
| SUG-023 | P2 | Write rollback and preview-safety procedures | S |

---

### SUG-001
**Secure the uncommitted work safely**
Priority: P1  Status: Proposed  Effort: S
References: RISK-001, RISK-008, Q-01, Q-02, Q-08

Finding:
- [OBSERVED] At the start of the analysis, `git status` showed 40 tracked files modified or deleted and 19 untracked entries. `PROJECT_FOUNDATION/` was added afterwards.
- [OBSERVED, local refs, no fetch] Local `shop-first` is one commit ahead of `origin/shop-first`; that commit is already on `origin/main`.
- [OBSERVED] No uncommitted change is under `prisma/`.

Reason: the uncommitted work exists only on one disk.

Scope:
- In: preserving the work, a local commit on `shop-first`, and a push of that branch only after the checks below.
- Out: pushing to or merging into `master` or `main` (SUG-002), deploying, fixing code.

Affected files: those listed by `git status`.

Risks:
- [DOCUMENTED, `docs/deployment.md:219-225`] A push to a non-production branch builds with the Preview environment, and that build runs `prisma migrate deploy` against whatever database Preview is given. If Preview shares the production database, a push could migrate production. This applies to any migration not yet applied there, even though the uncommitted work adds none.
- A push to the production branch can deploy and migrate production.
- Whether the repository is connected to Vercel, which branch is production and how Preview is configured are **UNVERIFIED** (Q-01).
- A Preview with mail settings can send sign-in links; a Preview with live payment keys can take money [DOCUMENTED, same section].
- Secrets, output folders or unfinished work could enter history.

Dependencies: Q-08 (include this folder or not), Q-01, Q-02, and read access to the Vercel project settings before any push.

Implementation guidance:
1. First keep a copy of the working folder outside the repository, in a protected place. Keep `.env` values in a secret manager, not in the copy.
2. Review the diff. Stage named paths, not everything. Confirm no `.env*` file other than `.env.example`, and no `.local-db`, `.e2e-output` or backup file, is staged.
3. Commit locally on `shop-first`. This needs no network and triggers no build.
4. Before any push, confirm in Vercel: the production branch; whether other branches build previews; that Preview `DATABASE_URL` and `DIRECT_DATABASE_URL` differ from Production; that Preview has no mail settings and only test payment keys. If any point cannot be confirmed, do not push.
5. Push `shop-first` only, without force. Then check what Vercel did.

Acceptance criteria:
- Every change present at the start is committed or listed as deliberately excluded with a reason.
- The staged list was checked and contains no secret or output file.
- A second copy exists off the working folder (remote branch or protected copy).
- If pushed: the checks in step 4 are recorded in the tracker, and no production deployment or production migration resulted.
- `git status` shows only the deliberate exclusions.

### SUG-002
**Reconcile `main` and `master`**
Priority: P1  Status: Proposed  Effort: S
References: RISK-006, Q-01, DEC-016

Finding: [OBSERVED, local refs, no fetch] `b036d6c` is on `origin/main` but not `origin/master`. [IMPLEMENTED] `.github/workflows/ci.yml:8` runs push CI for `master` only. [DOCUMENTED] `docs/deployment.md` says to push `master`.
Reason: a change can sit unchecked and undeployed, or be deployed from an unintended branch.
Affected files: `.github/workflows/ci.yml`, `docs/deployment.md`, remote and host settings.
Risks: changing the production branch can trigger a deployment, which runs migrations.
Dependencies: SUG-001, SUG-005, Q-01.
Implementation guidance: fetch; confirm the production branch in Vercel; choose one branch; take a database dump per the runbook; merge by pull request; retire the other.
Acceptance criteria: CI and Vercel both name the same branch and commit; the unused branch is removed or documented.

### SUG-003
**Prove backups can be restored**
Priority: P1  Status: Proposed  Effort: M
References: RISK-002, Q-02, Q-03, Q-04

Finding: [DOCUMENTED] `docs/runbook-backup-restore.md` records the drill as not run (no PostgreSQL client tools), the Neon restore window as unknown and alerting as not configured.
Reason: orders, accounts and product photographs are in the database.
Affected files: operations; the runbook's blanks.
Risks: a restore may fail when needed.
Dependencies: PostgreSQL client tools at the server's major version or newer; Q-03, Q-04.
Implementation guidance: follow the runbook (monthly dump and one before each risky migration, drill, restore into a Neon branch). Decide the targets it does not set. Starting proposals for the owner: RPO 24 hours or less, RTO 4 hours or less, keep monthly dumps 12 months; take extra dumps while trading if a month of orders is too much to lose.
Acceptance criteria: `npm run ops:backup-drill` prints `DRILL PASSED`; one restore into a Neon branch is recorded with matching counts; the register in [BACKUP_REGISTER](BACKUP_REGISTER.md) has both entries; owner and restore window are written in.

### SUG-004
**Complete launch prerequisites**
Priority: P1  Status: Proposed  Effort: L
References: RISK-004, Q-05

Finding: [IMPLEMENTED] `src/content/site.ts:99` has `prelaunch: true`; `site.business` fields (`:81`, `:85`) and phone (`:62`) are empty. [DOCUMENTED] Catalogue and portrait images are placeholders.
Reason: required before real orders. Pre-launch mode turns several configuration failures into warnings (`src/lib/env-production.ts`).
Affected files: `src/content/site.ts`, photographs, host environment.
Risks: [INFERRED] with pre-launch on, a deployment without mail or shared rate limits starts anyway, so customers could order without receipts.
Dependencies: SUG-002, SUG-003, SUG-005, the P2 items, Q-04, Q-05.
Implementation guidance: work through `docs/launch-checklist.md`; supply real facts only; set `prelaunch` to `false` last.
Acceptance criteria: a production build passes `check-env` with no warnings; the checklist is signed off.

### SUG-005
**Run the full quality gate in isolation**
Priority: P1  Status: Proposed  Effort: M
References: RISK-009

Finding: [OBSERVED] no gate command has been run during this work. [DOCUMENTED] Counts in `docs/launch-checklist.md` and the change log describe earlier trees.
Reason: the current tree is UNVERIFIED.
Scope: running and recording only. No fixes.
Affected files: none in the working folder.

Risks:
- Database damage. The build applies migrations, `db:seed` wipes data, and [IMPLEMENTED, `scripts/smoke/smoke-purchase.mjs`] the smoke test writes to the database named by the environment and places an order. A variable left unset can be filled from `.env`.
- Real external effects. [IMPLEMENTED, `src/lib/env.ts:120-123`] a local production server (`VERCEL_ENV` unset) is allowed to send mail. Mail, payment, rate-limit or assistant settings picked up from `.env` would be real.
- Another server already on port 3000 would receive the smoke test, whatever database it uses.

Dependencies: SUG-001 (a commit to test); Node 24; network access for installs; an empty local PostgreSQL database used for nothing else.

Implementation guidance:
1. Work in a fresh clone of the SUG-001 commit in a separate empty folder. It has no `.env`. Do not copy one in.
2. Set in that shell: `DATABASE_URL` and `DIRECT_DATABASE_URL` pointing at the scratch database on a loopback host; a throwaway `AUTH_SECRET`; `NEXTAUTH_URL` and `NEXT_PUBLIC_SITE_URL` as `http://localhost:3000`.
3. Leave unset: `EMAIL_SERVER_*`, `RAZORPAY_*`, `UPSTASH_*`, `ANTHROPIC_API_KEY`, `ERROR_WEBHOOK_URL`, `VERCEL_ENV`, `SMOKE_BASE_URL`, `SEED_ALLOW_REMOTE_RESET`. Leave `TEST_DATABASE_URL` unset so integration tests start their own database.
4. Install with `npm ci`.
5. Check the host and database name of both URLs, without printing passwords. Stop unless both are the loopback scratch database.
6. Prepare it: `npx prisma generate`, `npx prisma migrate deploy`, `npm run db:seed`. Never remove the seed's remote-host refusal.
7. Run `typecheck`, `lint`, `audit:contrast`, `audit:ink`, `test`, `test:integration`.
8. Run `npm run build`.
9. Install the browser: `npx playwright install chromium`.
10. Confirm port 3000 is free. Run `npm start`; in a second shell with the same variables run `npm run smoke`; then `npm run audit:layout`; stop the server.
11. Run `npm run test:e2e`, which creates its own database.
12. Record results, then delete the scratch database and clone.

Acceptance criteria:
- Both URLs were confirmed as scratch before the first database command.
- No mail, payment or other external service was contacted by the application.
- Every command's result is in the [verification log](PROJECT_TRACKER.md#verification-log) with date and commit.
- All exit zero. Any failure has an ISSUE ID, and this suggestion stays open.
- Readiness rows change to VERIFIED only for behaviour the run exercised.

### SUG-006
**Guard the quick stock edit against a concurrent sale**
Priority: P2  Status: Proposed  Effort: S
References: RISK-003, ISSUE-001, Q-02

Finding: [IMPLEMENTED] `setProductStock` writes an absolute value with an unconditional `update` (`src/app/actions/admin.ts:155-171`). The list row compares only with the value it was rendered with, and on refusal restores that old value without refreshing (`src/components/admin/product-admin-row.tsx:35-45`). The full edit form is guarded by `expectedStock`; this path is not.
Reason: [INFERRED] if a piece sells while the list is open and the admin then enters a number above zero, a sold one-of-one can go back on sale. Not reproduced.
Scope: that action, that row and a new integration test. The 0–999 validation stays. No schema change. Status changes are out of scope.
Affected files: the two above and a new `*.int.test.ts`.
Risks: admins see a new "stock changed, check and retry" refusal; a signature change must reach every caller.
Dependencies: SUG-001; a SUG-005 run as the baseline.
Implementation guidance: pass the rendered stock as `expectedStock`; apply with `updateMany` where id and stock both match; if nothing matched, return a refusal; refresh the row after a refusal.

Expected test results (none run):

| ID | Case | Expected result |
|---|---|---|
| TC-001 | Row shows 1, piece sells, admin submits 2 with expected 1 | Refused with a message; stock stays 0 |
| TC-002 | No intervening change, submit 2 with expected 1 | Accepted; stock 2 |
| TC-003 | Two concurrent submits from the same expected value | Exactly one accepted; stock equals its value |
| TC-004 | Product no longer exists | Refused with the existing missing-piece message |
| TC-005 | Caller is not an admin | Refused; stock unchanged |
| TC-006 | Negative, fractional or above 999 | Refused; stock unchanged |

Acceptance criteria:
- TC-001 to TC-006 pass when run.
- In a browser, after a refusal the row shows the current database value.
- The existing suite, including the rate-limit and admin guard tests, still passes under the SUG-005 method.

### SUG-007
**Bring README and deployment guide up to date**
Priority: P2  Status: Proposed  Effort: S
References: ISSUE-006

Finding: [IMPLEMENTED] mismatches DA-01 to DA-13 in [DOCUMENTATION_AUDIT](DOCUMENTATION_AUDIT.md). DA-14 is withdrawn.
Reason: following them can misconfigure webhooks or mislead a new developer.
Affected files: `README.md`, `docs/deployment.md`, `docs/launch-checklist.md`.
Risks: low.
Dependencies: SUG-001; Q-01 for branch wording.
Implementation guidance: keep one source per topic and link to it. For DA-05, the handler processes `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed` and `refund.created`; document one subscription list and confirm it in test mode (SUG-010). For DA-13, date any test count or remove it.
Acceptance criteria: each of DA-01 to DA-13 is re-inspected and no longer applies.

### SUG-008
**Make enquiry retention match the privacy page**
Priority: P2  Status: Proposed  Effort: M
References: RISK-007, ISSUE-002, Q-06, DEC-018

Finding: [IMPLEMENTED] the privacy page says enquiries are kept "while they are useful, then deleted" (`src/app/privacy/page.tsx:206`). [INFERRED from a search of `src`] nothing deletes an enquiry; admins can only mark one handled (`src/app/actions/admin.ts:121`).
Reason: a published promise with no mechanism in the application. [ASSUMPTION] no manual process exists; Q-06 confirms.
Affected files: admin enquiries, privacy page.
Risks: deletion is irreversible.
Dependencies: Q-06; legal review.
Implementation guidance: decide a period; add admin deletion or a scheduled job, or change the wording.
Acceptance criteria: either an enquiry past the period is removed by the chosen mechanism, or the page wording matches actual practice.

### SUG-009
**Shorten the hold on unpaid online orders**
Priority: P2  Status: Proposed  Effort: S
References: ISSUE-003, Q-04, DEC-017

Finding: [IMPLEMENTED] hold is 60 minutes (`src/content/policy.ts`) but the job is scheduled daily (`vercel.json:3`).
Reason: [INFERRED] an abandoned payment can keep a one-of-one off sale for about a day. Applies only when Razorpay is on.
Affected files: `vercel.json`, hosting plan.
Risks: [DOCUMENTED] a more frequent Vercel cron needs a paid plan.
Dependencies: Q-04.
Implementation guidance: move to a plan allowing hourly cron, or use an external scheduler with `CRON_SECRET`.
Acceptance criteria: the scheduler log shows the new frequency and an expired test order is released within it.

### SUG-010
**Prove payments and refunds against Razorpay test mode**
Priority: P2  Status: Proposed  Effort: M
References: RISK-005

Finding: [DOCUMENTED] `docs/deployment.md` states refunds were exercised only against a fake.
Reason: money handling is UNVERIFIED against the provider.
Affected files: none unless behaviour differs.
Risks: using live keys by mistake.
Dependencies: SUG-005; a Razorpay test account; a non-production deployment with its own database (SUG-023); Razorpay's current documentation.
Implementation guidance: follow section 3 of `docs/launch-checklist.md`.
Acceptance criteria: payment, partial refund, full refund, failed payment and a dashboard refund each leave the expected order and refund records, recorded in the verification log.

### SUG-011
**Make the open cash-on-delivery cap race-free**
Priority: P3  Status: Proposed  Effort: S
References: ISSUE-004, Q-06

Finding: [IMPLEMENTED] the count (`src/app/actions/checkout.ts:197`) happens before the order transaction (`:224`).
Reason: [INFERRED] simultaneous orders under one email can exceed the cap; the per-email checkout limit bounds it.
Affected files: `checkout.ts`.
Risks: extra locking in checkout.
Dependencies: SUG-005.
Implementation guidance: re-count inside the transaction under a per-email advisory lock.
Acceptance criteria: a concurrent integration test never exceeds the cap.

### SUG-012
**Add timeouts to two Razorpay calls**
Priority: P3  Status: Proposed  Effort: S
References: none

Finding: [IMPLEMENTED] `createRazorpayOrder` (`src/lib/payments.ts:44`) and `fetchRazorpayPayment` (`:98`) pass no abort signal; two other calls do (`:132`, `:204`).
Reason: a hung provider ties up the request.
Affected files: `payments.ts`.
Risks: too short a timeout causes false failures.
Dependencies: SUG-005.
Implementation guidance: `AbortSignal.timeout`, as in the other calls.
Acceptance criteria: a test with a stalled fetch fails within the timeout and leaves the order payable.

### SUG-013
**Validate inputs in two admin actions**
Priority: P3  Status: Proposed  Effort: S
References: none

Finding: [IMPLEMENTED] `updateShipping` (`src/app/actions/admin.ts:100-115`) does not parse the order number or limit lengths; it and `markEnquiryHandled` use `update`.
Reason: [INFERRED] a missing row throws; text is unbounded. Admin only.
Affected files: `admin.ts`.
Risks: low.
Dependencies: SUG-005.
Implementation guidance: reuse `orderNumberSchema`, cap lengths, use `updateMany` and check the count.
Acceptance criteria: tests with bad input and a missing row return a refusal without throwing.

### SUG-014
**Flag money owed when a partly refunded order is cancelled**
Priority: P3  Status: Proposed  Effort: S
References: ISSUE-005

Finding: [IMPLEMENTED] `refundPending` is true only when payment status is `PAID` (`src/lib/order-state.ts:180`).
Reason: [INFERRED] cancelling a `PARTIALLY_REFUNDED` order sets no refund-due marker.
Affected files: `order-state.ts`, `customer-cancel.ts`.
Risks: payment status vocabulary is shared with refund logic.
Dependencies: SUG-005.
Implementation guidance: derive money owed from `summariseRefunds`.
Acceptance criteria: an integration test (pay, partially refund, cancel) shows the remaining amount as owed.

### SUG-015
**Revalidate the catalogue on every restock path**
Priority: P3  Status: Proposed  Effort: S
References: none

Finding: [IMPLEMENTED] admin order status changes revalidate `/` and admin pages only (`src/app/actions/admin.ts:92-96`); [INFERRED from reading the route] the expiry cron revalidates nothing.
Reason: a restocked piece can look sold until timed revalidation.
Affected files: `admin.ts`, cron route.
Risks: more regeneration.
Dependencies: SUG-005.
Implementation guidance: call `revalidateCatalogue()` after a cancellation.
Acceptance criteria: after an admin cancellation the product page shows the piece available on the next request.

### SUG-016
**Define pruning for growing tables**
Priority: P3  Status: Proposed  Effort: M
References: none

Finding: [INFERRED from a search of `src`] no scheduled deletion of `WebhookEvent`, abandoned guest carts or expired `VerificationToken` rows.
Reason: unbounded growth and unnecessary retention.
Affected files: a new job.
Risks: deleting webhook events too early reopens replay.
Dependencies: retention periods agreed with the owner; SUG-003.
Implementation guidance: choose retention per table; extend the cron.
Acceptance criteria: a test shows only rows older than the period are removed.

### SUG-017
**Validate and de-duplicate check constraints**
Priority: P3  Status: Proposed  Effort: S
References: none

Finding: [IMPLEMENTED] migrations add two constraints for non-negative stock (`Product_stock_nonnegative`, `Product_stock_nonnegative_check`) and overlapping ones for order totals; the later set is `NOT VALID`.
Reason: old rows may be unchecked; duplicates confuse.
Affected files: a new migration.
Risks: validation fails if bad rows exist.
Dependencies: SUG-003, SUG-005.
Implementation guidance: inspect data, validate, drop duplicates in a new migration. Never edit applied ones.
Acceptance criteria: `pg_constraint.convalidated` is true for each remaining constraint on a restored copy.

### SUG-018
**Decide on newsletter confirmation**
Priority: P3  Status: Proposed  Effort: M
References: none

Finding: [IMPLEMENTED] subscribing upserts the address (`src/app/actions/forms.ts:97`); a `confirmed` column exists.
Reason: [INFERRED] anyone can subscribe somebody else's address, within rate limits.
Affected files: `forms.ts`, mail.
Risks: fewer completed sign-ups.
Dependencies: owner decision; working mail.
Implementation guidance: signed confirmation link, or record the decision not to.
Acceptance criteria: unconfirmed addresses are excluded from export, or the decision is in the decision log.

### SUG-019
**Plan CSP enforcement**
Priority: P3  Status: Proposed  Effort: M
References: none

Finding: [IMPLEMENTED] the policy is report-only and allows inline script (`next.config.mjs:106-114`). [DOCUMENTED] `CLAUDE.md` forbids enforcing without owner approval.
Reason: the browser enforces no restriction yet.
Affected files: `next.config.mjs`.
Risks: enforcing early can block checkout.
Dependencies: SUG-005, SUG-010, owner approval.
Implementation guidance: follow `CLAUDE.md` and the launch checklist.
Acceptance criteria (gate for enforcing only): an empty CSP message file across the end-to-end run and a clean Razorpay test-mode checkout.

### SUG-020
**Track the beta auth dependency and audit packages**
Priority: P3  Status: Proposed  Effort: S
References: none

Finding: [IMPLEMENTED] `next-auth` is `5.0.0-beta.32`; `.npmrc` sets `legacy-peer-deps` and discusses nodemailer 9 while `package.json` requires 10. `npm audit` is UNVERIFIED (not run).
Reason: beta churn and unchecked advisories.
Affected files: `package.json`, `.npmrc`.
Risks: upgrades can change auth behaviour.
Dependencies: SUG-005; Auth.js release notes.
Implementation guidance: audit, read release notes, upgrade with end-to-end tests.
Acceptance criteria: audit results recorded; suite passes after any upgrade.

### SUG-021
**Reduce oversized and unused modules**
Priority: P3  Status: Proposed  Effort: M
References: none

Finding: [OBSERVED] `globals.css` 1,045 lines, `queries.ts` 810, `store-assistant.tsx` 797, `process-journey.tsx` 767; 58 non-test files directly in `src/lib`. [INFERRED from a name search] `src/components/home/collection-cards.tsx` is not imported.
Reason: harder to review and navigate.
Affected files: those named. The overall structure stays ([PROPOSED_STRUCTURE](PROPOSED_STRUCTURE.md)).
Risks: CSS order, `React.cache` identity and guard tests that scan paths are easy to break.
Dependencies: SUG-001, SUG-005.
Implementation guidance: only when already editing the area: split `queries.ts` by domain, split `globals.css` by concern, group `src/lib` into folders one at a time; confirm the unused component with the type checker before removing it.
Acceptance criteria: the full gate passes after each step with no behaviour change.

### SUG-022
**Make CI build the way deployment builds**
Priority: P3  Status: Proposed  Effort: S
References: none

Finding: [IMPLEMENTED] CI runs `npx next build` (`.github/workflows/ci.yml:110`), skipping `snapshot-actions`, so the smoke test falls back to the live manifest (`scripts/smoke/smoke-purchase.mjs:39`).
Reason: [INFERRED] possible flaky smoke results.
Affected files: `ci.yml`.
Risks: `npm run build` also runs checks and migrations.
Dependencies: SUG-002.
Implementation guidance: add the snapshot step after the build.
Acceptance criteria: a CI run shows smoke reading the snapshot.

### SUG-023
**Write rollback and preview-safety procedures**
Priority: P2  Status: Proposed  Effort: S
References: RISK-008, Q-01

Finding: [INFERRED from a search of `docs/deployment.md`] it has no rollback procedure. [DOCUMENTED] It gives preview rules (`docs/deployment.md:219-232`) whose application is UNVERIFIED.
Reason: a bad release or a preview pointed at production has no written, checked response.
Affected files: `docs/deployment.md`.
Risks: low for writing; testing a rollback needs a non-production deployment.
Dependencies: Q-01, SUG-003.
Implementation guidance: document redeploying the previous release, keeping migrations backward compatible, taking a dump first, and a pre-push check of preview database, mail and payment settings. Keep real customer data out of preview databases, because non-production mail previews print recipient and body to the log.
Acceptance criteria: the procedure is written, the preview settings are checked and recorded, and one rollback is rehearsed outside production.
