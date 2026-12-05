# Documentation Audit

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named documentation reviewer; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: after each documentation change or audit.
Related: [SUG-007](SUGGESTIONS.md#sug-007) · [ISSUE-006](PROJECT_TRACKER.md#known-issues) · [README](README.md)

## Inventory

| Document | Last commit [OBSERVED] | Assessment (static reading) |
|---|---|---|
| `CLAUDE.md` | modified in working tree | Most detailed; no mismatch confirmed where sampled. Very long |
| `README.md` | 2026-11-30 | Outdated in several places |
| `docs/deployment.md` | 2026-12-02 | Useful, some contradictions |
| `docs/launch-checklist.md` | 2026-11-30 | Useful; minor staleness |
| `docs/runbook-backup-restore.md` | 2026-11-30 | Usable; blanks to fill |
| `docs/frontend-change-log.md` | 2026-11-22 | Historical record |
| `docs/site-documentation.html` / `.pdf` | HTML 2026-11-30 | Mentions a "welcome block"; body not read [ASSUMPTION: partly historical] |
| `.env.example` | tracked | Thorough |

## Mismatches (IMPLEMENTED: compared by inspection)

| ID | Where | Says | Code or other source says |
|---|---|---|---|
| DA-01 | `README.md:5`, `:153` | React Three Fiber, `components/three/` | No such folder or dependency; README's own motion section says removed |
| DA-02 | `README.md:130`, `:468` | 35 products | `README.md:52`, `CLAUDE.md` and `docs/deployment.md:299` say 43 sample pieces |
| DA-03 | `README.md:467` | 73 unit tests | `docs/frontend-change-log.md:196` records 575 on its own date; the tree now has 45 unit test files |
| DA-04 | `README.md:396` | Node `>=20` | `package.json` engines `24.x` |
| DA-05 | `README.md:399-402` (duplicated paragraph) | Webhook events `payment.captured`, `order.paid`, `payment.failed` | `docs/deployment.md:373` and `docs/launch-checklist.md:64` list refund events and omit `order.paid` |
| DA-06 | `README.md:407` | `unsafe-eval` still present | Not in `next.config.mjs` |
| DA-07 | `README.md:255` | Mail delivered whenever `NODE_ENV=production` | Also needs `VERCEL_ENV` unset or `production` (`src/lib/env.ts`) |
| DA-08 | `README.md:348`; `docs/deployment.md:144` | No `vercel.json` | It exists with a cron |
| DA-09 | `README.md:486-488` ("Browsing") | The shop is the home page at `/`, and `/shop` redirects to `/` | `README.md:141`, `CLAUDE.md` and the code have an editorial home at `/` and the shop at `/shop` |
| DA-10 | `README.md:582` | Chat assistant removed | Restored; present in code |
| DA-11 | `docs/deployment.md:31-33`, `:228` | No Redis; commission images and mail | The production check requires Upstash outside pre-launch; commissions were removed |
| DA-12 | `docs/launch-checklist.md:85` | WhatsApp button appears on `/custom` | `/custom` redirects to `/shop` |
| DA-13 | `docs/launch-checklist.md:74`; `docs/frontend-change-log.md:196` | 319 and 316 integration tests, neither presented as current-tree results | Snapshots from different dates; current results UNVERIFIED |
| DA-14 | — | Withdrawn | `CLAUDE.md` says the edit form guards stock, which is accurate. The unguarded quick edit is a code finding (ISSUE-001, SUG-006), not a documentation mismatch |

## Duplication in existing documentation

| Topic | Places |
|---|---|
| Deployment steps | `README.md`, `docs/deployment.md` |
| Conventions | `CLAUDE.md`, `README.md` |
| Launch tasks | `README.md` table, `docs/launch-checklist.md` |
| Environment variables | `.env.example`, `docs/deployment.md`, `README.md` |

The authoritative source for each is in [README](README.md#authoritative-document-per-topic).

## Gaps

[INFERRED from the file list and what was read] No named owners; no incident procedure; no rollback procedure (SUG-023); no licence file; no API reference before this one.
