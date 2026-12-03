# Security Architecture

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named security reviewer; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when authentication, authorization, data handling or headers change.
Related: [API_DOCUMENTATION](API_DOCUMENTATION.md) · [SUGGESTIONS](SUGGESTIONS.md) · [`CLAUDE.md`](../CLAUDE.md)

**NOT READY FOR PRODUCTION TRADING** — Runtime behaviour, quality gates, payment/refund workflows and backup restoration remain unverified.

This is static inspection, not a penetration test. Statements are IMPLEMENTED unless labelled; behaviour is UNVERIFIED. No P0 was confirmed in what was read.

## Assets and trust boundaries

Assets: customer personal data, orders, money movement, admin access, secrets, one-of-one stock.
Boundaries: browser → app (all actions and handlers are public endpoints); Razorpay → webhook; scheduler → cron; app → database and third parties.

## Authentication (`src/auth.ts`)

Database sessions, 30 days. Magic link, 30 minutes, limited by caller and recipient; console delivery refused in production. Google optional, accepted only with a verified address; account linking by email is enabled (`:111`). Localhost auth URLs are dropped on Vercel.

## Authorization matrix

| Capability | Guest | Customer | Admin |
|---|---|---|---|
| Browse, bag, checkout | Yes | Yes | Yes |
| View an order | Signed 1-hour cookie | Own | All |
| Cancel or return | Guest orders with cookie | Own | All via admin |
| Review | No | After delivery | After delivery |
| Catalogue, orders, refunds, exports | No | No | Yes |

Enforcement: `requireAdmin()` first in admin pages and layout; `checkAdminWrite()` in admin actions and handlers; own-row scoping in account actions; tests `admin-guards.test.ts`, `authorisation.int.test.ts` exist (UNVERIFIED: not run).

## Threats and controls

| Threat | Control | Residual |
|---|---|---|
| Price tampering | Server-side prices | — |
| Forged payment | HMAC checks, provider lookup, amount match | Provider behaviour untested (SUG-010) |
| Replay | Event table, conditional claims | — |
| Order enumeration | Number plus email, signed cookie, two limits | Legacy GET link carries email in URL |
| Brute force and spam | Upstash limits with per-instance fallback | Weaker without Upstash; newsletter unconfirmed (SUG-018) |
| Stock hoarding | COD cap, expiry job, limits | ISSUE-003, ISSUE-004 (SUG-009, SUG-011) |
| Malicious upload | Byte sniffing, size cap, `nosniff`, SVG refused | — |
| Open redirect | `safeCallbackPath` | — |
| XSS | React escaping; inner HTML used for JSON-LD and the project's markdown renderer, which has tests | CSP report-only (SUG-019); JSON-LD escaping: [TBD: need a review; from a security reviewer; blocks closing this threat] |
| SQL injection | Prisma; raw queries seen use tagged templates | — |
| CSV formula injection | [DOCUMENTED] prefixing in `csv.ts` | UNVERIFIED |
| Dependency flaws | Overrides in `package.json` | Audit not run (SUG-020) |

## Headers (`next.config.mjs`)

`nosniff`, referrer policy, `X-Frame-Options`, permissions policy, CSP report-only, HSTS only on production deployment; framework header removed.

## Data protection and privacy

Export and self-deletion exist; orders retained and detached. Enquiry retention gap: ISSUE-002, RISK-007 (SUG-008). Analytics opt-in. Assistant text goes to Anthropic only when switched on.

## Secrets

Names are listed in `.env.example`; values live in `.env` (ignored by Git and Vercel upload) or the host. A pattern search of tracked files (Anthropic, Razorpay live, AWS, private key, Neon formats) matched nothing; only `.env.example` appears among env files in history. This search is limited and is not a full secret scan. `.env` was not opened.

## Logging

[DOCUMENTED] Structured JSON with redaction (`src/lib/log.ts`; tests exist). [IMPLEMENTED] Non-production mail previews print recipient and body to the console (`src/lib/mail/transport.ts`). Handling: SUG-023.

## Incident handling

[TBD: need a named incident contact, escalation and customer notification process; from the store owner; blocks incident response (Q-03)] Technical signals: `level:error`, `webhook.signature_invalid`, `refund.outcome_unknown`, `payment.late_for_cancelled_order`. Rotate a secret in the host and redeploy; rotating `AUTH_SECRET` signs everyone out and invalidates signed links.
