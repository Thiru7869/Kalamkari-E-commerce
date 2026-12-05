# Test Strategy

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named QA owner; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a test level, tool or gate changes.
Related: [`CLAUDE.md`](../CLAUDE.md) ("End-to-end tests", "Before you push") · [PROJECT_TRACKER](PROJECT_TRACKER.md)

**NOT READY FOR PRODUCTION TRADING** — Runtime behaviour, quality gates, payment/refund workflows and backup restoration remain unverified.

**No test was executed.** Presence of tests is OBSERVED; their results are UNVERIFIED.

## Levels

| Level | Tool | Present | Environment | Data |
|---|---|---|---|---|
| Unit | Vitest (`vitest.config.mts`) | 45 files | Node, no database | In-test |
| Integration | Vitest (`vitest.integration.config.mts`) | 20 files | Throwaway or CI PostgreSQL | Migrated schema |
| End-to-end | Custom harness on Playwright | 7 specs: admin, customer, forms, keyboard, lifecycle, quick-view (uncommitted), shop | Own PostgreSQL ([IMPLEMENTED] runner); refuses other databases [DOCUMENTED] | Seeded |
| Smoke | `scripts/smoke` | 1 script | Running server; places an order | Writes to the database in the environment; scratch only |
| Static | `tsc`, ESLint (`src` only) | Yes | — | — |
| Audits | contrast, ink, layout | Yes | Layout needs a server | — |

## Areas with dedicated tests (by file name)

Checkout and safety, payments and webhooks, refunds, returns, order state, expiry, authorization and admin guards, products and images, account and privacy flows, rate limits and coverage, environment checks, security headers, uploads and body limits, tokens, redirects, content shape.

## Gaps

| Gap | Link |
|---|---|
| Quick stock edit racing a sale | SUG-006 |
| Concurrent COD cap | SUG-011 |
| Partial refund followed by cancel | SUG-014 |
| Real Razorpay, real SMTP | SUG-010 |
| Restore drill | SUG-003 |
| Load and performance regression | [TBD: need a decision on whether it is required; from the store owner and tech lead; blocks any performance claim] |
| Screen reader and physical devices | `docs/launch-checklist.md` |
| Coverage measurement | Not configured in the inspected Vitest files |

[INFERRED] Gaps for SUG-006, SUG-011 and SUG-014 rest on reading the code; test bodies were not read. [IMPLEMENTED] ESLint covers `src` only. Planned cases TC-001 to TC-006 are in [SUG-006](SUGGESTIONS.md#sug-006).

## Quality gates

The command list is in `CLAUDE.md` ("Before you push"); CI is `.github/workflows/ci.yml`.

Entry: the isolated setup in [SUG-005](SUGGESTIONS.md#sug-005).
Exit: every command exits zero and results are in the [verification log](PROJECT_TRACKER.md#verification-log).

Separate gates, not part of every run:

- Before live payment keys: a Razorpay test-mode run [DOCUMENTED] (SUG-010).
- Before enforcing CSP only: an empty CSP message file across the end-to-end run and a test-mode checkout [DOCUMENTED] (SUG-019).

## Safety

[IMPLEMENTED] The build applies migrations, `db:seed` wipes data, the smoke test writes an order, and a local production server is allowed to send mail. Follow SUG-005 (RISK-009).

## Risk-based priority

1. Money and stock. 2. Access control and privacy. 3. Purchase path in a browser. 4. Accessibility and layout. 5. Content.
