# Deployment Architecture

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named operations owner; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when environments, pipeline, schedule or hosting change.
Related: [`docs/deployment.md`](../docs/deployment.md) (step-by-step) · [`docs/launch-checklist.md`](../docs/launch-checklist.md) · [BACKUP_REGISTER](BACKUP_REGISTER.md)

**NOT READY FOR PRODUCTION TRADING** — Runtime behaviour, quality gates, payment/refund workflows and backup restoration remain unverified.

The live host configuration was not inspected. Statements about it are ASSUMPTION or DOCUMENTED until confirmed in the Vercel and Neon consoles.

## Environments

| Environment | Database | Mail | Payments |
|---|---|---|---|
| Local | `npm run dev` local database (`.local-db`) | Printed | Off or test |
| CI | Postgres 16 container | Printed | Off |
| Preview [DOCUMENTED rules; actual setup UNVERIFIED] | Own database | Not configured | Test keys |
| Production [ASSUMPTION] | Neon | SMTP | Live when approved |

[IMPLEMENTED] CI uses PostgreSQL 16. [DOCUMENTED] The runbook mentions version 18 for local development. [TBD: need the production database version; from operations; blocks choosing client tools (Q-04)]

[DOCUMENTED, `docs/deployment.md:219-225`] A push to a non-production branch builds as Preview and runs `prisma migrate deploy` against the database Preview is given (RISK-008).

## Topology [IMPLEMENTED]

One Next.js application; one PostgreSQL; one daily cron (`vercel.json`). No object storage or queue. Upstash is required by the production check outside pre-launch.

## Pipeline

```mermaid
flowchart LR
  PR[Pull request or push to master] --> CI
  CI[typecheck, lint, audits, unit, integration, build, smoke, layout, e2e]
  Branch[Production branch TBD] --> Vercel
  Vercel[check-env, prisma generate, migrate deploy, next build, action snapshot] --> Live
```

[IMPLEMENTED] CI contains no deploy step. [ASSUMPTION] Vercel deploys on push; the production branch is unconfirmed (Q-01, RISK-006). [INFERRED] Nothing in the repository makes deployment wait for CI.

## Configuration

Variable names and meaning: `.env.example`. Build-time: every `NEXT_PUBLIC_*`, and HSTS from `VERCEL_ENV`. Safety checks: `scripts/build/check-env.ts` and `src/instrumentation.ts`; while `site.prelaunch` is true, URL, mail, Upstash and business-detail problems only warn, unless a live Razorpay key is set.

## Rollback

- [INFERRED from a search of `docs/deployment.md`] No rollback procedure is documented; see SUG-023.
- [IMPLEMENTED] Migrations run during the build; rolling back code does not undo one.
- [INFERRED] A build that migrates and then fails leaves the new schema under the old code.

## Observability

Structured logs; optional error webhook; `/api/health`. None of uptime monitoring or log alerting is configured in the repository. [TBD: need a monitor, alerts and an alert owner; from operations; blocks noticing failures (Q-03)]

## Cost considerations [DOCUMENTED in `docs/deployment.md`; not rechecked]

Vercel Hobby is for non-commercial use and allows daily cron only; a commercial shop needs a paid plan or another host. Neon free tier has a short restore history. Anthropic and Razorpay are usage-priced.
