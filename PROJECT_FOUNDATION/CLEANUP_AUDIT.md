# Cleanup Audit

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft, awaiting approval
Owner: [TBD: need a named approver for deletions; from the store owner; blocks every removal below]  Last updated: 2026-12-03
Update rule: after each approved cleanup batch, or when the audit is repeated.
Related: [PROJECT_TRACKER](PROJECT_TRACKER.md) · [SUGGESTIONS](SUGGESTIONS.md) · [TEST_STRATEGY](TEST_STRATEGY.md)

**Audit only. Nothing was deleted, moved, renamed or installed. This file is the only change this audit made.**

## 1. Verdict

**Readiness: READY FOR BATCH 1 ONLY** (local, Git-ignored artifacts). Every other batch is **NOT READY** until its verification has run and the unfinished work in the tree is settled.

| Opportunity | Size | Risk |
|---|---|---|
| Local ignored artifacts (batch 1) | about 1,046 MB of 2,316 MB (45%) | Low |
| Archiving the generated site report (batch 2) | about 8.0 MB of tracked files | Low |
| Unused code and three packages (batches 3 and 4) | tens of KB of source; about 1.1 MB installed | Low to medium |
| Unused style definitions (batch 5) | a few KB of source | Medium (visual) |

The tracked repository is already lean. Almost all the weight is local clutter that never reaches GitHub. No bundle-size or build-time gain is claimed for batches 3 to 5: unreachable code is not bundled today.

## 2. Scope, method and limits

Measured on 2026-12-03 at commit `f65ae89` on `shop-first`.

| Measure | Value |
|---|---|
| Files in the project folder | 44,712 |
| Folders | 5,083 |
| Total size | 2,315.9 MB |
| Files examined one by one (outside `node_modules`, `.next`, `.git`, `.local-db`) | 919 |
| Tracked files | 683, plus 1 untracked test file |
| Empty folders | 26, all inside generated or tool folders; none in source |

| Area | Files | Size |
|---|---|---|
| `node_modules/` | 39,222 | 1,304.4 MB |
| `.next/` | 1,552 | 774.5 MB |
| `.playwright-mcp/` | 220 | 123.5 MB |
| `.local-db/` | 1,459 | 65.9 MB |
| `.git/` | 1,560 | 24.1 MB |
| `docs/` | 6 | 8.0 MB |
| `.e2e-output/` | 12 | 6.1 MB |
| `public/` | 204 | 5.8 MB |
| `src/` | 398 | 2.2 MB |
| Everything else | 79 | 1.4 MB |

Method: file walk with content hashes; import graph from Next.js route files, middleware, instrumentation, `scripts/`, `prisma/`, root configs and tests, including `import()` and `vi.mock`; name search for unused exports; literal and template search for assets, styles and theme keys; `package-lock.json` closure for packages.

Limits:

- Static analysis. **No removal below has been tried**, so every "safe" rating is an inference until its verification runs.
- A name search cannot see names assembled at run time. One such case was found and kept (section 5.4).
- `.env`, `.e2e-output/` contents and database files were measured, not opened or hashed.
- No production database, host dashboard or external service was accessed. Which image paths a live database refers to is UNVERIFIED.

### Working tree during the audit

The tree already held uncommitted work from the stock-concurrency task (SUG-006), left exactly as it was:

- `src/app/actions/admin.ts`
- `src/components/admin/product-admin-row.tsx`
- `src/app/actions/admin-actions-guard.int.test.ts`
- `src/lib/authorisation.int.test.ts`
- `scripts/e2e/specs/admin.mjs`
- `src/app/actions/admin-stock.int.test.ts` (new)

No cleanup should be mixed into these changes. A baseline quality run on `f65ae89`, in a separate clone with a scratch database, passed generate, migrate, seed, typecheck, lint, contrast, ink, unit tests, integration tests, build, smoke and the layout audit. The end-to-end suite **failed one step**: in the `quick-view` spec, "add to bag from the window writes the cart" (`locator.click` timed out after 30 s; 16 of 17 steps in that spec passed, and the other six specs passed). The cause is not yet diagnosed. The browser reported no Content-Security-Policy messages.

## 3. Classification summary

| Class | Meaning | Items |
|---|---|---|
| SAFE TO REMOVE | Regenerable or leftover, nothing depends on it | Section 4 |
| SAFE TO ARCHIVE | Keep a copy outside the project | Section 5.1 |
| POTENTIALLY REDUNDANT | Verify first | Sections 5.2 to 5.6 |
| KEEP | Needed | Section 6 |
| DO NOT TOUCH | Sensitive or high risk | Section 7 |

Priority: **P0** never remove · **P1** high risk, investigate · **P2** removable after verification · **P3** safe candidate.

## 4. SAFE TO REMOVE (P3): batch 1

All are ignored by Git or inside `node_modules`.

| Path | Size | Purpose | Evidence | Effect of removal | Condition |
|---|---|---|---|---|---|
| `node_modules/@next/.swc-win32-x64-msvc-ApbFYWfS/` | 141.5 MB | None: a retired copy npm leaves after an interrupted replace | Dot-prefixed random-suffix twin of `@next/swc-win32-x64-msvc`; nothing resolves a dot-prefixed package | None expected | Stop running Next processes |
| `.next/cache/` | 699.5 MB | Build cache | Next.js recreates it | Next build is slower once | Stop `next dev` and `next start` |
| rest of `.next/` | 75.0 MB | Last build output | Recreated by `npm run build` or `npm run dev` | `npm start`, smoke and e2e need a new build | Same |
| `.playwright-mcp/` | 123.5 MB (115 png, 8 jpg, 47 log, 50 yml) | Browser-automation screenshots and logs | Listed in `.gitignore` as local only; no code reads it | None | Owner confirms no screenshot is still wanted. Contents not read |
| `.e2e-output/` | 6.1 MB (6.0 MB is one generated test file) | Last end-to-end run | Rewritten by `npm run test:e2e` | Loses that run's logs and CSP survey file | Keep `csp-messages.tsv` if it is wanted as CSP evidence |
| `tsconfig.tsbuildinfo` | 0.45 MB | TypeScript incremental cache | Recreated by `npm run typecheck` | First check is slower | None |

Total: about **1,046 MB**.

## 5. Candidates that need a decision or verification

### 5.1 SAFE TO ARCHIVE (P2): batch 2

| Path | Size | Purpose | Evidence | Recommended action |
|---|---|---|---|---|
| `docs/site-documentation.pdf` | 7.92 MB | Rendered site report | Referenced only by its renderer; `docs/frontend-change-log.md:169` calls it stale | Copy outside the project, then remove |
| `docs/site-documentation.html` | 0.06 MB | Source of that PDF | Its renderer expects screenshots in `.shots/`, which is absent, so the PDF cannot be rebuilt as it was | Archive with the PDF |
| `scripts/dev/make-docs-pdf.mjs` | about 2 KB | Renders the pair above | Not in `package.json`, CI or any document | Archive with the PDF |

Also update the sentence at `docs/frontend-change-log.md:169`. Removing these shrinks the checkout and deployment upload, **not** the Git history.

`docs/frontend-change-log.md` is historical but small and still informative: keep it.

### 5.2 Unreachable source files (P2): batch 3

No route, configuration, script or test imports these.

| Path | Size | Notes before removal |
|---|---|---|
| `src/components/home/collection-cards.tsx` | 4.4 KB | Its data `homeCollectionCards` (`src/content/catalogue.ts:384`) is also unused. The pictures it names are used elsewhere and stay |
| `src/components/ui/primitives.tsx` | 0.7 KB | A compatibility barrel with no importer. `bundle-boundaries.test.ts` names it; tidy that test, `badge.tsx` and `dialog.tsx` comments, and the `CLAUDE.md` "First-load JavaScript" bullet |
| `src/components/ui/card.tsx` | 1.1 KB | Reached only through the barrel |
| `src/components/ui/select.tsx` | 3.6 KB | Same |
| `src/components/ui/separator.tsx` | 0.7 KB | Same |
| `src/components/ui/tabs.tsx` | 1.6 KB | Same |

`accordion`, `checkbox`, `radio-group`, `dialog`, `badge`, `quantity-stepper` and `skeleton` are imported directly and stay.

### 5.3 Unused exports inside live files (P2): batch 3

Remove the symbol only, never the file.

| Symbol | File | Note |
|---|---|---|
| `useScrollDirection` | `components/layout/use-scroll-direction.ts` | `useScrollState` in the same file is used |
| `KalamMark` | `components/layout/wordmark.tsx` | |
| `KalamFrame` | `components/motion/kalam-border.tsx` | `KalamBorder` is used |
| `RegisterRule` | `components/motion/kalam-rule.tsx` | Check the other component in the file still needs the `.register-rule` styles |
| `HOME_RAIL_ITEM` | `components/shop/product-card.tsx` | |
| `DialogTrigger` | `components/ui/dialog.tsx` | |
| `getLenis` | `lib/smooth-scroll.ts` | |
| `razorpayMissingVariables` | `lib/payments.ts` | **P1**: payment module; confirm no planned operational use |
| `getOtherTypes` | `lib/queries.ts` | `CLAUDE.md` still describes it on the product page, and a later section says that block is gone. Correct the document with the removal |
| `homeCollections` | `content/home.ts` | Editorial copy: owner decides |
| `heritageClose` | `content/heritage.ts` | Editorial copy: owner decides |
| `hasDirectContactChannel`, `mobileTabs` | `content/site.ts` | The mobile tab bar keeps its own list |

`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`, `SelectValue` and `SelectGroup` leave with their files. A further 31 exports are used only inside their own file; removing the word `export` saves nothing and is not recommended.

### 5.4 Styles and theme keys (P2): batch 5

| Candidate | Where | Note |
|---|---|---|
| `.home-tight` (3 rules), `.home-cards`, `.cloth-texture`, `.pb-tabbar`, `.motion-safe-only`, `.dye-draw`, `.depth-drift` | `src/app/globals.css` | No class use found. `.pb-tabbar` reserved room for the phone tab bar: check content is not hidden behind the bar before removing |
| `@keyframes cloth-fill` | `src/app/globals.css:762` | No reference |
| Animations `draw-stroke`, `dye-bloom`, `enter-rise`, `rule-draw`, `kalam-trail`, `scroll-hint`, `frame-draw`, `petal-open`, `vine-breathe`, `ink-in` and their keyframes | `tailwind.config.ts` | Referenced only inside the config |
| Spacing `safe-top`, `safe-bottom` | `tailwind.config.ts:358` | No use found |

**Keep:** `.caption-from-*` and `.count-from-*` look unused but are built at run time in `hero-carousel.tsx`. Keep `.no-print` (part of the print rule) and the `pachcha` and `geru` palette entries (design tokens).

### 5.5 Dependencies (P2): batch 4

| Package | Used by | Action |
|---|---|---|
| `@radix-ui/react-select` | only `ui/select.tsx` | Remove after batch 3 |
| `@radix-ui/react-separator` | only `ui/separator.tsx` | Remove after batch 3 |
| `@radix-ui/react-tabs` | only `ui/tabs.tsx` | Remove after batch 3 |

Together 13 locked packages of 658, about 1.06 MB.

**Not unused, although nothing imports them:** `@types/node`, `@types/nodemailer`, `@types/react`, `@types/react-dom`, `typescript` (type checking), `tailwindcss`, `postcss`, `autoprefixer` (PostCSS config; `postcss` is also in `overrides`), `eslint`, `eslint-config-next` (loaded by name through `FlatCompat`), `tsx` (build and seeds), `wait-on` (CI), `prisma`. `@anthropic-ai/sdk` serves the opt-in assistant; `gsap` and `lenis` are loaded lazily.

Large installed packages (`next`, `@prisma/*`, `@embedded-postgres/*`) are required. One lockfile only. `.npmrc` `legacy-peer-deps=true` is explained in the file and stays.

Related, not cleanup: 21 files import `server-only`, which is not declared or installed; Next.js supplies it and the baseline build passed.

### 5.6 Duplicate assets and documents (P1): no removal proposed

| Item | Detail | Why it stays |
|---|---|---|
| Product placeholders | 55 groups, 148 files with identical content, 1.32 MB redundant; all under `public/images`. 177 product files are 43 sample slugs × 4 views plus 5 category heroes, all referenced | Paths are built from seed data, and a live database or an order's image snapshot may hold them. Replace when real photographs arrive; check the database before deleting |
| `family/vijaya-lakshmi.jpg` and `viswanath-reddy.jpg` | Identical placeholders | Both named in `content/family.ts` |
| `placeholder-cloth.jpg` and one product view | Identical | Different roles; the placeholder is a code fallback |
| Deployment, environment and convention text repeated in `README.md`, `docs/`, `CLAUDE.md`, `.env.example` | See [DOCUMENTATION_AUDIT](DOCUMENTATION_AUDIT.md) | Correct and link them ([SUG-007](SUGGESTIONS.md#sug-007)); do not delete |
| `public/video/opening.mp4` | 2.9 MB, in use | Re-encoding could save space; that is a content change, not cleanup |
| Git history | Two 8 MB PDF versions | Rewriting a pushed public history is destructive for under 16 MB. **Not recommended** |

## 6. KEEP

- All of `src/app/` (pages and route handlers are discovered by path), `src/middleware.ts`, `src/instrumentation*.ts`, `src/auth.ts`.
- All other components, `src/lib/`, `src/content/`, and `src/test/` (used by the integration run).
- Every test file and `scripts/e2e/`.
- `scripts/build/`, `scripts/audit/`, `scripts/smoke/`, `scripts/ops/` (backup and restore), `scripts/dev/dev.mjs`, `scripts/dev/generate-placeholders.mjs`.
- All files in `public/` outside the groups above: icons, manifest, service worker, favicon, social images, screenshots, store pictures, journal images.
- Configuration: `package.json`, `package-lock.json`, `next.config.mjs`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, both Vitest configs, `prisma.config.ts`, `vercel.json`, `.vercelignore`, `.gitignore`, `.gitattributes`, `.npmrc`, `.env.example`, `.github/`.
- `README.md`, `CLAUDE.md`, `docs/deployment.md`, `docs/launch-checklist.md`, `docs/runbook-backup-restore.md`, `PROJECT_FOUNDATION/`.
- `node_modules/` apart from the leftover folder. It is reinstallable, so removing it saves space only until the next install.

## 7. Never remove (P0) and do not touch

| Item | Reason |
|---|---|
| `.env` | Live local secrets; not opened |
| `.local-db/` | The local development database. A PostgreSQL process was using it during the audit. Deleting it loses local data |
| `prisma/schema.prisma`, `prisma/migrations/` including `migration_lock.toml` | Deployed databases depend on the exact history |
| `prisma/seed*.ts` | Reference data, the sample catalogue and test setup |
| `CommissionRequest` and `CommissionReference` tables | Kept for account export and deletion |
| `.git/` | History and the unpushed commits |
| Payment, order, refund, return, auth, rate limit, CSP and admin guard code and their tests | Money and security controls |
| `src/app/api/` webhooks, cron and health routes | Called from outside the code base |
| `public/sw.js`, `manifest.webmanifest`, `public/icons/` | Installed PWA clients request them |
| `public/images/products/`, `images/family/` | Possibly referenced by database rows and order snapshots |
| `docs/runbook-backup-restore.md`, `scripts/ops/` | Recovery |
| `next-env.d.ts` | Generated by Next.js and read by TypeScript |
| `C:\Users\reddy\Kalamkari-safety-backup-2026-12-03` (outside the project, 62 MB) | The only second copy of work not yet pushed. Keep until those commits are safely off this machine |

A temporary quality-run clone of about 1.4 GB also exists outside the project in this session's scratch folder. It is not part of the repository.

## 8. Finding that is not cleanup but affects it

`.vercelignore` does not list `.local-db/`, `.playwright-mcp/`, `.e2e-output/` or `PROJECT_FOUNDATION/`. The file's own comment says `vercel deploy` does not read `.gitignore`, so a command-line deployment from this folder could upload a local database, session files and logs. This is INFERRED; no dry run was made. Deployments through Git do not include ignored files. Recommendation: add those entries, as a separate approved change.

## 9. Proposed deletion list and order

Nothing below happens without approval, batch by batch.

| Order | Batch | Content | Priority | Reversible |
|---|---|---|---|---|
| 0 | Settle the current work | Finish, verify and commit SUG-006 | prerequisite | — |
| 1 | Local artifacts | Section 4, six items, about 1,046 MB | P3 | Regenerable, except old screenshots and logs |
| 2 | Archive | Section 5.1, three files, about 8.0 MB | P2 | Git and the archive copy |
| 3 | Dead code | Six files (5.2) and the unused symbols (5.3) | P2 | `git revert` |
| 4 | Packages | Three Radix packages (5.5) | P2 | `git revert`, then `npm ci` |
| 5 | Styles | Section 5.4 | P2 | `git revert` |

Batch 1 could run before batch 0, but not while the quality run or a dev server is using `.next` or `node_modules`.

One commit per batch from 2 onward, so each can be reverted alone.

### Structure after batches 1 to 4

```text
Before                                   After
.next/ (774 MB)                          rebuilt on demand
.playwright-mcp/ (123 MB)                absent
.e2e-output/ (6 MB)                      rebuilt on demand
docs/  deployment, checklist, runbook,   docs/  deployment, checklist, runbook,
       change log, site report ×2               change log
scripts/dev/  3 files                    scripts/dev/  2 files
src/components/ui/  includes card,       src/components/ui/  without them
       primitives, select, separator, tabs
src/components/home/collection-cards.tsx absent
```

No folder reorganisation is proposed.

## 10. Verification strategy

### Gate for any tracked change (batches 2 to 5)

In a clean clone with no `.env` and a scratch loopback database: `npm ci` → `prisma generate`, `migrate deploy`, `db:seed` → `typecheck`, `lint`, `audit:contrast`, `audit:ink`, `test`, `test:integration` → `build` → `npm start` with `smoke` and `audit:layout` → `test:e2e`. Compare with the baseline in section 2; any new failure rejects the batch.

### Per batch

| Batch | Extra proof |
|---|---|
| 1 | `npm run dev` starts and serves `/` and `/api/health`; `npm run typecheck`; `npm run build` against a scratch database |
| 2 | Search finds no remaining reference; gate not otherwise affected |
| 3 | Search each removed name again just before removal; full gate |
| 4 | `npm ci` from the new lockfile, review the lockfile difference removes only the 13 packages; full gate |
| 5 | Screenshots (`npm run shots`) before and after at phone and desktop widths, light and dark; check the hero slide captions, the phone tab bar spacing, print preview and reduced motion |

### Workflows

| Workflow | How it is checked | Not covered automatically |
|---|---|---|
| Startup | build, `npm start`, `/api/health`, smoke | |
| Authentication and authorisation | admin guard and authorisation tests; e2e admin and customer | Real Google and email sign-in |
| Customer shopping | e2e shop, quick-view, keyboard, forms | |
| Product management | admin product integration tests; e2e admin | |
| Cart and checkout, COD | smoke; integration tests; e2e lifecycle | |
| Online payment | integration tests of confirmation and webhooks | Test-mode Razorpay checkout, by hand |
| Orders and inventory | integration tests; e2e lifecycle and admin | |
| Refunds and returns | integration tests; e2e lifecycle | A real test-mode refund |
| Admin | e2e admin | |
| Database operations | migrate and seed on scratch; integration run | Backup and restore drill (`ops:backup-drill`) |
| API integrations | webhook and route tests | Live mail, Upstash, AI assistant |
| Responsive interface | `audit:layout` at six widths | Visual judgement |
| SEO and metadata | e2e sitemap checks; fetch `/robots.txt`, `/sitemap.xml`, page metadata | |
| PWA and service worker | fetch manifest, icons and `sw.js` with 200 | Install on a phone |
| Production deployment | CI, then a preview deployment after approval, with its database confirmed separate from production | Production, only by explicit approval |

## 11. Risks

| Risk | Consequence | Control |
|---|---|---|
| A name built at run time is mistaken for unused | Broken animation or style | Section 5.4 keeps the found case; screenshots in batch 5 |
| An image path exists only in a database row | Broken picture on a live page or old order | No asset deletion proposed |
| Cleanup mixed with unfinished work | Hard to review or revert | Batch 0 and one commit per batch |
| `.next` removed under a running server | Server errors until restart | Stop processes first |
| `CLAUDE.md` drifts from the code | Future mistakes | Update it in the same commit as a removal |
| Deleting local logs loses debugging evidence | Cannot revisit an old issue | Owner confirms batch 1 |

## 12. Approval needed

Reply with the batch numbers to carry out, and for batch 3 say whether the unused editorial copy (`homeCollections`, `heritageClose`) should go or stay.
