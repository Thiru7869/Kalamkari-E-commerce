# Project Foundation

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named project lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a document is added, removed or changes ownership.
Related: [`../README.md`](../README.md) · [`../CLAUDE.md`](../CLAUDE.md) · [PROJECT_TRACKER](PROJECT_TRACKER.md)

**NOT READY FOR PRODUCTION TRADING** — Runtime behaviour, quality gates, payment/refund workflows and backup restoration remain unverified.

Analysis and planning documents from a read-only inspection of the working tree on 2026-12-03. They change no code or configuration and do not replace the existing documentation.

## Reading order

1. [PROJECT_ANALYSIS](PROJECT_ANALYSIS.md)
2. [SUGGESTIONS](SUGGESTIONS.md)
3. [PROJECT_TRACKER](PROJECT_TRACKER.md)
4. [ARCHITECTURE](ARCHITECTURE.md), then [SYSTEM_DESIGN](SYSTEM_DESIGN.md)
5. As needed: [FRONTEND](FRONTEND_ARCHITECTURE.md) · [DATABASE](DATABASE_ARCHITECTURE.md) · [API](API_DOCUMENTATION.md) · [SECURITY](SECURITY_ARCHITECTURE.md) · [DEPLOYMENT](DEPLOYMENT_ARCHITECTURE.md) · [TEST_STRATEGY](TEST_STRATEGY.md)
6. [PROPOSED_STRUCTURE](PROPOSED_STRUCTURE.md) · [DOCUMENTATION_AUDIT](DOCUMENTATION_AUDIT.md) · [DECISION_LOG](DECISION_LOG.md) · [BACKUP_REGISTER](BACKUP_REGISTER.md) · [RESOURCE_REFERENCE](RESOURCE_REFERENCE.md)
7. [GENERATION_REPORT](GENERATION_REPORT.md)

## Authoritative document per topic

| Topic | Authoritative source |
|---|---|
| Coding conventions, quality gate command list | `../CLAUDE.md` |
| Deployment steps | `../docs/deployment.md` |
| Launch tasks | `../docs/launch-checklist.md` |
| Backup frequency and restore procedure | `../docs/runbook-backup-restore.md` |
| Database columns | `../prisma/schema.prisma` |
| Environment variables | `../.env.example` |
| Rate-limit values | `../src/lib/rate-limit-core.ts` |
| Evidence and status labels | This file |
| Readiness, open questions, milestones, risks, issues, verification log | `PROJECT_TRACKER.md` |
| Recommendations, their dependencies and acceptance criteria | `SUGGESTIONS.md` |
| Decisions | `DECISION_LOG.md` |
| Analysis ratings and reading coverage | `PROJECT_ANALYSIS.md` |
| Flows and order states | `SYSTEM_DESIGN.md` |
| Authentication and access | `SECURITY_ARCHITECTURE.md` |
| Test inventory and gaps | `TEST_STRATEGY.md` |
| Backup history | `BACKUP_REGISTER.md` |
| Documentation mismatches | `DOCUMENTATION_AUDIT.md` |

Other documents link to these. The readiness statement above is repeated on purpose.

## Evidence and status labels

| Label | Meaning |
|---|---|
| DOCUMENTED | Information exists in project documentation |
| IMPLEMENTED | Implementation was confirmed through code inspection |
| VERIFIED | Behaviour was confirmed through actual execution or testing |
| UNVERIFIED | Not validated through execution |
| TBD | Requires an explicit decision or external information |

Static inspection is not runtime verification: everything marked IMPLEMENTED is still UNVERIFIED. No application behaviour is marked VERIFIED, because nothing was run.

Supplementary labels:

| Label | Meaning |
|---|---|
| OBSERVED | Repository or Git state read with a read-only command; says nothing about behaviour |
| INFERRED | Reasoned from evidence, including "nothing found" searches |
| ASSUMPTION | Unconfirmed |

A bracketed TBD states what is needed, from whom and what it blocks.

## Update rules

- Register every recommendation in SUGGESTIONS; elsewhere link by ID.
- Update the tracker and decision log with each significant change.
- Never reuse an ID.
- Never put secret values or customer data in these files.
- Where a document disagrees with the code, the code is current behaviour; fix the document.
