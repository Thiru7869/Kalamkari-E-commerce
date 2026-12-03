# Project Tracker

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named project lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: weekly during active work and on every status change.
Related: [SUGGESTIONS](SUGGESTIONS.md) · [DECISION_LOG](DECISION_LOG.md) · [labels](README.md#evidence-and-status-labels) · [`docs/launch-checklist.md`](../docs/launch-checklist.md)

Authoritative for readiness, open questions, milestones, blockers, risks, known issues and the verification log.

## Phase

Pre-launch ([IMPLEMENTED] `site.prelaunch: true`). [OBSERVED] Uncommitted development on `shop-first`.

## Readiness classification

**NOT READY FOR PRODUCTION TRADING** — Runtime behaviour, quality gates, payment/refund workflows and backup restoration remain unverified.

| Area | Documented | Implemented (code inspection) | Verified (execution) |
|---|---|---|---|
| Catalogue, bag, checkout (COD) | DOCUMENTED | IMPLEMENTED: server code; UI mostly not read | UNVERIFIED |
| Online payment and refunds | DOCUMENTED | IMPLEMENTED: server code | UNVERIFIED |
| Returns, cancellation, guest tracking | DOCUMENTED | IMPLEMENTED: server code | UNVERIFIED |
| Accounts, export, deletion | DOCUMENTED | IMPLEMENTED: server code | UNVERIFIED |
| Admin | DOCUMENTED | IMPLEMENTED: server actions; screens mostly not read | UNVERIFIED |
| Listing quick view, home changes | DOCUMENTED | IMPLEMENTED in part (read route), uncommitted; components not read | UNVERIFIED |
| Backups and restore | DOCUMENTED | Scripts present [OBSERVED], not inspected | UNVERIFIED |
| Monitoring and alerting | DOCUMENTED | IMPLEMENTED: logging and health only; no alerting | UNVERIFIED |
| CSP enforcement | DOCUMENTED | Not implemented: report-only | UNVERIFIED |
| Business details, photography | DOCUMENTED as missing | Not implemented | UNVERIFIED |

## Open questions

| ID | Question | Owner | Blocks | Related | Status |
|---|---|---|---|---|---|
| Q-01 | Which branch does production deploy, `main` or `master`, and is Vercel connected with previews on? | Store owner | Any push in SUG-001; SUG-002; SUG-023 | DEC-016 | Open |
| Q-02 | Is anything live now with real customer data? | Store owner | Urgency of SUG-003, SUG-006, SUG-008; risk of SUG-001 | — | Open |
| Q-03 | Who owns the project, documents, operations, backups and incidents? | Store owner | Review sign-off; SUG-003; alerting | — | Open |
| Q-04 | What are the Neon plan, restore window and database version, and which hosting plan will be used? | Operations with store owner | SUG-003, SUG-004, SUG-009 | DEC-017 | Open |
| Q-05 | What are the legal name, registered address, GSTIN, grievance officer and phone number? | Store owner | SUG-004 | — | Open |
| Q-06 | How long are enquiries kept (and is there a manual process), and what is the cash-on-delivery maximum? | Store owner with legal reviewer | SUG-008; checkout policy; SUG-011 context | DEC-018, DEC-019 | Open |
| Q-07 | The first approval mentioned "modifications above" but listed none. Were any meant? | Requester | Confirming the foundation plan is complete | — | Open |
| Q-08 | Should `PROJECT_FOUNDATION/` be committed? | Store owner | SUG-001 acceptance | DEC-020 | Open |

## Milestones

Listed in execution order. No dates agreed.

| Order | ID | Milestone | Exit criteria | Status |
|---|---|---|---|---|
| 1 | MS-001 | Work secured | SUG-001 accepted | Not started |
| 2 | MS-002 | Tree verified | SUG-005 accepted | Not started |
| 3 | MS-007 | Branches reconciled | SUG-002 accepted | Not started |
| 4 | MS-003 | Recoverable | SUG-003 accepted | Not started |
| 5 | MS-004 | Pre-trading defects settled | SUG-006, SUG-007, SUG-008, SUG-009, SUG-023 accepted or declined in the decision log | Not started |
| 6 | MS-005 | Provider proven | SUG-010 accepted | Not started |
| 7 | MS-006 | Launch | SUG-004 accepted | Not started |

## Blockers

| Blocker | Blocks | Needs |
|---|---|---|
| Production branch and preview settings unknown | MS-001 push, MS-007 | Q-01 |
| Seller and grievance details, phone | MS-006 | Q-05 |
| Real photographs | MS-006 | Store |
| Hosting and database plan | MS-003, MS-006 | Q-04 |
| Razorpay test account [ASSUMPTION: availability unconfirmed] | MS-005 | Store |

## Risks

| ID | Risk | Consequence | Mitigation |
|---|---|---|---|
| RISK-001 | Uncommitted work lost | Rework | SUG-001 |
| RISK-002 | Database cannot be restored | Loss of orders and photographs | SUG-003 |
| RISK-003 | Sold piece relisted | Two buyers, one piece | SUG-006 |
| RISK-004 | Launch with pre-launch relaxations | Missing mail or shared limits | SUG-004 |
| RISK-005 | Provider behaves unlike test fakes | Payment or refund errors | SUG-010 |
| RISK-006 | `main` and `master` stay diverged | Unchecked or unintended deployment | SUG-002 |
| RISK-007 | Enquiry retention promise not met | Privacy complaint or legal exposure | SUG-008 |
| RISK-008 | A push migrates an unintended database | Production schema changed without intent | SUG-001, SUG-023 |
| RISK-009 | Quality gate run against real data or services | Data wiped, orders or mail created | SUG-005 |

## Known issues

Found by inspection; none reproduced by execution.

| ID | Issue | Suggestion |
|---|---|---|
| ISSUE-001 | Unguarded quick stock edit | SUG-006 |
| ISSUE-002 | Enquiry deletion promised, not implemented | SUG-008 |
| ISSUE-003 | Unpaid holds can last about a day | SUG-009 |
| ISSUE-004 | COD cap race | SUG-011 |
| ISSUE-005 | No refund-due marker after partial refund then cancel | SUG-014 |
| ISSUE-006 | Stale documentation | SUG-007 |

## Verification log

| Date | Commit | Command or check | Environment | Result |
|---|---|---|---|---|

No runs recorded.

## Changelog

| Date | Change |
|---|---|
| 2026-12-03 | Project foundation generated in `PROJECT_FOUNDATION/` |
| 2026-12-03 | Documentation review, then approved corrections ([GENERATION_REPORT §11](GENERATION_REPORT.md#11-correction-run)) |
