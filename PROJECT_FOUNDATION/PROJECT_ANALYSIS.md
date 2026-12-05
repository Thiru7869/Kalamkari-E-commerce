# Project Analysis

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts (e-commerce site)  Status: Draft
Owner: [TBD: need a named project lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when the stack, structure or an assessment rating changes.
Related: [SUGGESTIONS](SUGGESTIONS.md) · [ARCHITECTURE](ARCHITECTURE.md) · [DOCUMENTATION_AUDIT](DOCUMENTATION_AUDIT.md) · [GENERATION_REPORT](GENERATION_REPORT.md)

**NOT READY FOR PRODUCTION TRADING** — Runtime behaviour, quality gates, payment/refund workflows and backup restoration remain unverified.

Labels are defined in [README](README.md#evidence-and-status-labels). Everything here comes from static inspection of the working tree on 2026-12-03, including uncommitted changes. Nothing was built, tested or run.

## 1. Summary

- [DOCUMENTED] An online shop for a family workshop in Srikalahasti selling hand-painted, mostly one-of-one Kalamkari pieces (`README.md:3`, `CLAUDE.md`).
- [IMPLEMENTED] One Next.js application with one PostgreSQL database. No separate backend.
- [IMPLEMENTED, server code] Customer features: search, bag, wishlist, checkout (cash on delivery; Razorpay when configured), guest order tracking, cancellation, returns, reviews, account export and deletion, newsletter, enquiries, chat assistant endpoint.
- [IMPLEMENTED, server actions] Admin: orders, refunds, returns, products with photographs, enquiries, newsletter export. [DOCUMENTED] Customer pages are read-only (not read here).
- [IMPLEMENTED] Custom commissions were removed; their tables remain (`prisma/schema.prisma`, `CommissionRequest`).

## 2. Stack

| Area | Technology | Evidence |
|---|---|---|
| Framework | Next.js 15.5.29 (installed), App Router; React 19.3.1 | `node_modules/*/package.json` |
| Language | TypeScript, strict | `tsconfig.json` |
| Data | Prisma 6.19.3, PostgreSQL | `prisma/schema.prisma` |
| Auth | next-auth 5.0.0-beta.32, database sessions; magic link, optional Google | `src/auth.ts` |
| UI | Tailwind 3, Radix primitives, GSAP, Lenis | `package.json` |
| Services (optional) | Razorpay, SMTP, Upstash Redis, Anthropic, Vercel Analytics | `.env.example` |
| Hosting | Vercel (daily cron); Neon is the documented database | `vercel.json`, `docs/deployment.md` |
| Runtime | Node 24.x required; 24.22.0 on this machine | `package.json`, `node --version` |

## 3. Size and structure

- [OBSERVED] 87 commits; branch `shop-first` at `b036d6c`.
- [OBSERVED] 431 `.ts`, `.tsx`, `.mjs` and `.css` files, about 62,000 lines (tracked and untracked non-ignored files).
- [OBSERVED] 28 Prisma models, 8 migrations, 14 route handlers, 102 files under `src` declaring `'use client'`.
- Test inventory: [TEST_STRATEGY](TEST_STRATEGY.md).

| Directory | Responsibility |
|---|---|
| `src/app` | Pages, route handlers, `actions/` (server actions) |
| `src/components` | UI by feature |
| `src/content` | All editorial copy and store policy values |
| `src/lib` | Domain services, access control, validation, mail, queries |
| `prisma` | Schema, migrations, three seeds |
| `scripts` | Audits, build checks, dev server, e2e, smoke, backup tooling |
| `docs` | Deployment, launch checklist, backup runbook, change log, site report |

## 4. Working tree

[OBSERVED] At the start of the analysis: 40 tracked files modified or deleted and 19 untracked entries, none staged. They include the listing quick view (`src/app/api/quick-view/`, `src/components/shop/quick-view*`), hidden story pages (`src/app/story/`) and home page changes. See [SUG-001](SUGGESTIONS.md#sug-001).

[OBSERVED, local remote-tracking refs; no fetch] `origin/main` is at `b036d6c`; `origin/master` (the remote default) and `origin/shop-first` are at `534633f`; local `master` is 45 commits behind `origin/master`. See [SUG-002](SUGGESTIONS.md#sug-002).

## 5. Assessment

Ratings judge what static inspection shows. Behaviour is UNVERIFIED throughout.

| Dimension | Rating | Justification and evidence |
|---|---|---|
| Architecture quality | Strong | Single services own the risky state: order status (`src/lib/order-state.ts`), payment confirmation (`order-payment.ts`), refunds (`refunds.ts`), returns (`return-service.ts`) |
| Separation of concerns | Adequate | Thin actions over services; some admin actions write the database directly with little validation (SUG-006, SUG-013) |
| Maintainability and scalability | Adequate | Thorough conventions in `CLAUDE.md`; several 500–1,000 line modules (SUG-021) |
| Security | Adequate | Role checks, rate limits, signed cookies, webhook verification read in code; CSP is report-only; dependencies not audited in this run |
| Performance | Not assessed | Caching and indexes read; nothing measured. Old figures in `docs/frontend-change-log.md` predate current changes |
| Reliability and errors | Strong | Conditional claims, row locks, idempotency keys, webhook event log, health endpoint. Exceptions: SUG-006, SUG-012 |
| Testing | Adequate | Broad suite present, including real-database and browser tests. Results UNVERIFIED; coverage not measured |
| Deployment readiness | Weak | Launch prerequisites empty (SUG-004); branches diverge (SUG-002) |
| Documentation | Adequate | `CLAUDE.md` is detailed and current in what was sampled; `README.md` is stale (SUG-007) |
| Operations and maintenance | Weak | No successful restore drill, no named owner, alerting is external and unconfigured (SUG-003) |

## 6. Findings

No P0 finding was confirmed in what was read. Findings, priorities and fixes are only in [SUGGESTIONS](SUGGESTIONS.md).

## 7. Coverage of reading

| Depth | Content |
|---|---|
| Read in full | `CLAUDE.md`, `README.md`, `docs/deployment.md`, `docs/launch-checklist.md`, `docs/runbook-backup-restore.md`, manifests and config, CI, schema, the phase-1, refunds, returns and status-check migrations, middleware, auth and guards, all server action files, route handlers for payments, cron, assistant, search, media, uploads, exports, health, client errors, CSP reports and quick view; order state, payment, expiry, refund, return, cancellation, cart and order-access services |
| Partly read | `src/lib/payments.ts`, `env.ts`, `rate-limit*.ts`, `queries.ts`, `account-data.ts`, mail transport, privacy page, `site.ts`, root and admin layouts, sitemap, robots, service worker, change log, some admin components |
| Searched only | Risky patterns (raw SQL, inner HTML, console use), common secret patterns, module references, test case counts |
| Not read | Most UI components and pages, test bodies, `0_init`, dye and product-image migrations, mail templates, seeds, audit and ops scripts, `src/content` copy, `docs/site-documentation.html` (headings only) and the PDF in `docs` |
| Added during review and correction | Order transition and return tables, CI workflow in full, integration test setup, first part of the end-to-end runner, backup runbook in full, preview section of the deployment guide, mail delivery rule |
| Not opened | `.env` (size recorded only) |

## 8. Omitted standard deliverables

| Omitted | Reason |
|---|---|
| REQUIREMENTS, TRACEABILITY, TEST_PLAN, TEST_CASES, TEST_TRACKER, ROADMAP, MILESTONES, TASKS | New-project workflow documents; writing them here would require inventing requirements |
| CHANGELOG | Folded into [PROJECT_TRACKER](PROJECT_TRACKER.md); Git history is the record |
| INTEGRATION_ARCHITECTURE | Merged into [SYSTEM_DESIGN](SYSTEM_DESIGN.md) |
| ML / data pipeline / mobile / infrastructure architecture | Not applicable |

## 9. Needs dynamic testing

Concurrency behaviour, Razorpay's real API, mail delivery, rate limits across instances, restore from backup, layout and accessibility on devices, performance, and whether the current uncommitted tree builds.
