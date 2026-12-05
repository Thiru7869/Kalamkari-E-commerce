# Decision Log

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named tech lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a significant decision is made or reversed. IDs are never reused.
Related: [ARCHITECTURE](ARCHITECTURE.md) · [open questions](PROJECT_TRACKER.md#open-questions) · [`CLAUDE.md`](../CLAUDE.md)

DEC-001 to DEC-014 record decisions DOCUMENTED in the repository (its documents or code comments). Dates are given only where a source states them. Alternatives are listed only where the source records them.

| ID | Date | Decision | Context and alternatives | Consequences | Status | Reference |
|---|---|---|---|---|---|---|
| DEC-001 | Not stated | PostgreSQL everywhere | SQLite failed on serverless | Same engine in development | Accepted | `CLAUDE.md` "The database" |
| DEC-002 | Not stated | Money as integer paise | Avoid rounding | One formatter | Accepted | `CLAUDE.md` "Money" |
| DEC-003 | Not stated | Single Next.js application | No separate backend | One deployable | Accepted | `docs/deployment.md` |
| DEC-004 | Not stated | Provider-neutral schema | No enums, arrays, JSON | Text statuses backed by checks | Accepted | `CLAUDE.md` |
| DEC-005 | Not stated | One service owns order status | Three places changed status with separate rules; the admin one could restock twice | Transition table | Accepted | `src/lib/order-state.ts` |
| DEC-006 | Not stated | `REFUNDED` only after money moves | Honest status | Pending rows and reconciliation | Accepted | `src/lib/refunds.ts` |
| DEC-007 | Not stated | Photographs stored in the database | No file host | Larger database and backups | Accepted | `prisma/schema.prisma` comment |
| DEC-008 | Not stated. The `/shop` legacy redirects first appear in commit `27ee402` of 2026-11-30 [OBSERVED] | Shop at `/shop`, editorial home at `/` | Earlier the shop was the home page | Legacy redirects | Accepted | `CLAUDE.md` |
| DEC-009 | 2026-11-29 | No commissions | Owner request | Redirects; tables kept | Accepted | `CLAUDE.md` |
| DEC-010 | 2026-11-30 | Pre-launch mode | Deploy before store details exist | Some checks only warn | Accepted | `CLAUDE.md` |
| DEC-011 | Not stated | CSP report-only until owner approves | Protect checkout | No enforcement yet | Accepted | `CLAUDE.md` |
| DEC-012 | Not stated | AI assistant opt-in with daily cap | Control spend and disclosure | Written answers by default | Accepted | `.env.example` |
| DEC-013 | Not stated | Daily expiry cron | Hosting plan limit | Longer holds (SUG-009) | Accepted | `docs/deployment.md` |
| DEC-014 | 2026-12-02 | Quick view on listings without hover opening | Owner approval | New public read route; code uncommitted | Accepted | `CLAUDE.md` |
| DEC-015 | 2026-12-03 | Create this foundation in `PROJECT_FOUNDATION/` only | User approved the plan | Existing files untouched | Accepted | [GENERATION_REPORT](GENERATION_REPORT.md) |
| DEC-021 | 2026-12-03 | Correct the foundation documents only | User approved the review corrections | Findings R-01 to R-11 addressed; no code change | Accepted | [GENERATION_REPORT §11](GENERATION_REPORT.md#11-correction-run) |

## Pending

Question wording, owner and blockers are in the [tracker](PROJECT_TRACKER.md#open-questions).

| ID | Decision needed | Question | Status |
|---|---|---|---|
| DEC-016 | Production branch | Q-01 | Open |
| DEC-017 | Hosting plan | Q-04 | Open |
| DEC-018 | Enquiry retention period | Q-06 | Open |
| DEC-019 | Cash-on-delivery maximum | Q-06 | Open |
| DEC-020 | Commit this folder | Q-08 | Open |
