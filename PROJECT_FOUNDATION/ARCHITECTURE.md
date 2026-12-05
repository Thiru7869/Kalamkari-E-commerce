# Architecture

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named architect or tech lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a component, boundary or external service changes; add a decision entry.
Related: [SYSTEM_DESIGN](SYSTEM_DESIGN.md) · [FRONTEND_ARCHITECTURE](FRONTEND_ARCHITECTURE.md) · [DATABASE_ARCHITECTURE](DATABASE_ARCHITECTURE.md) · [`CLAUDE.md`](../CLAUDE.md)

`CLAUDE.md` is the source of truth for conventions and invariants. This document gives the map and does not repeat them.

## Current architecture

Statements are IMPLEMENTED (code inspection) unless labelled. Runtime behaviour is UNVERIFIED. Labels: [README](README.md#evidence-and-status-labels).

### Context

```mermaid
flowchart LR
  Visitor --> App
  Admin --> App
  App[Next.js app on Vercel] --> DB[(PostgreSQL)]
  App -.optional.-> Razorpay
  Razorpay -.webhook.-> App
  App -.optional.-> SMTP
  App -.optional.-> Upstash[(Upstash Redis)]
  App -.optional.-> Anthropic
  App -.optional.-> ErrorHook[Error webhook]
  App -.optional.-> Google[Google sign-in]
  Cron[Vercel Cron, daily] --> App
```

### Layers

| Layer | Location | Rule |
|---|---|---|
| Edge middleware | `src/middleware.ts` | Three paths only: search redirect, tracking and sign-in limits |
| Pages (server components) | `src/app/**/page.tsx` | [DOCUMENTED convention; most pages not read] read through `src/lib/queries.ts` and services; no writes during render |
| Server actions | `src/app/actions` | Public endpoints that limit themselves; protected ones also check the caller |
| Route handlers | `src/app/api`, `media`, exports, uploads | Payments, webhooks, cron, streaming, files |
| Domain services | `src/lib` | Own state transitions and money |
| Content and policy | `src/content` | Copy and store-chosen values |
| Persistence | Prisma, `prisma/` | Constraints and partial unique indexes back the rules |

```mermaid
flowchart TD
  Pages --> Lib
  Actions --> Lib
  Routes --> Lib
  Lib --> Prisma --> DB[(PostgreSQL)]
  Lib --> Content
  Pages --> Components --> Content
```

### Single owners

| Concern | Owner |
|---|---|
| `Order.status` | `transitionOrder`, `src/lib/order-state.ts` |
| Marking an order paid | `confirmOrderPaid`, `src/lib/order-payment.ts` |
| Refunds | `src/lib/refunds.ts` with arithmetic in `refund-math.ts` |
| Returns | `src/lib/return-service.ts` with tables in `returns.ts` |
| Customer cancellation | `cancelAsCustomer`, `src/lib/customer-cancel.ts` |
| Mail | `src/lib/mail/` |
| Logging and error reporting | `src/lib/log.ts`, `report-error.ts` |

### Data flow: reading the shop

Visitor → server component → `queries.ts` → PostgreSQL. Home hero and shelf reads use the Next data cache under the `catalogue` tag for 60 seconds. Several catalogue pages revalidate on timers (300 s to 24 h). Cart, account, admin and API routes are read live.

### Quality attribute strategy

| Attribute | Mechanism |
|---|---|
| No double sale | Conditional stock decrement inside the order transaction |
| Money accuracy | Integer paise; server-side prices |
| Idempotency | Checkout token, webhook event table, conditional claims, refund idempotency key |
| Degradation | Optional services switch off or fall back |
| Safety of deployment | `check-env` at build and `instrumentation` at start (relaxed while pre-launch) |
| Accessibility | [DOCUMENTED] WCAG 2.2 AA conventions with audit scripts |

### Boundaries and known exceptions

- Admin catalogue status and stock actions write Prisma directly (ISSUE-001, SUG-006, SUG-013).
- `src/lib/env.ts` is shared with the edge bundle; Node-only checks are kept in `env-production.ts`.
- [INFERRED] `src/content/nav.ts` is split from `site.ts` to avoid an import cycle, as `CLAUDE.md` states; cycles were not machine-checked.

## Proposed architecture

No structural change. Recommendations are registered only in [SUGGESTIONS](SUGGESTIONS.md).
