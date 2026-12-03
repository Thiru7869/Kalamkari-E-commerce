# Proposed Structure

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named tech lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when top-level or `src` organisation changes.
Related: [ARCHITECTURE](ARCHITECTURE.md) · [SUG-021](SUGGESTIONS.md#sug-021)

## Current tree (abridged) [OBSERVED]

```text
.github/workflows/     CI
docs/                  deployment, checklist, runbook, change log, site report
prisma/                schema, migrations, seeds
public/                images, icons, video, manifest, service worker
scripts/               audit, build, dev, e2e, ops, smoke
src/
  app/                 pages, api, media, actions
  components/          by feature, plus ui, motion, providers
  content/             copy and policy
  lib/                 services, access, validation, mail
  test/                test setup and stubs
  auth.ts  middleware.ts  instrumentation*.ts
```

## Proposed tree

**Unchanged.** The structure follows Next.js App Router conventions, separates content from code and keeps domain rules in `src/lib` (IMPLEMENTED: inspected). No migration is proposed.

## Mapping

| Current | Proposed |
|---|---|
| All top-level and `src` directories | Same |

Optional module splits are registered only in [SUG-021](SUGGESTIONS.md#sug-021).

## Migration risks and adoption order

Apply only if SUG-021 is accepted: secure and verify first (SUG-001, SUG-005); move one group at a time; check tests that scan or pin file paths (`admin-guards.test.ts`, `rate-limit-coverage.test.ts`); run the full gate after each step.

## Naming [OBSERVED]

Kebab-case files; `*.test.ts` unit; `*.int.test.ts` integration; route folders follow URLs.

## Note

[OBSERVED] `PROJECT_FOUNDATION/` is untracked and not listed in `.gitignore` or `.vercelignore`. Whether to commit it is Q-08.
