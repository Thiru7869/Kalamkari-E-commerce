# System Design

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named tech lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a flow, state table or integration changes.
Related: [ARCHITECTURE](ARCHITECTURE.md) · [API_DOCUMENTATION](API_DOCUMENTATION.md) · [DATABASE_ARCHITECTURE](DATABASE_ARCHITECTURE.md)

Statements are IMPLEMENTED (code inspection) unless labelled. Runtime behaviour is UNVERIFIED. Labels: [README](README.md#evidence-and-status-labels).

## 1. Checkout (`src/app/actions/checkout.ts`)

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as placeOrder
  participant D as PostgreSQL
  B->>A: form + idempotency token
  A->>A: rate limit (address, email), validate
  A->>D: existing order for token? then redirect
  A->>D: read bag and live prices
  A->>A: COD cap checks
  A->>D: transaction: decrement stock if enough, create order, empty bag
  A-->>B: receipt mail (COD), signed access cookie, redirect
```

- Pieces are locked in a fixed order. A sold-out line rolls everything back.
- Order numbers are redrawn on collision, up to five attempts.
- COD orders start `CONFIRMED`; online orders start `PENDING`.

## 2. Online payment

1. `POST /api/razorpay` `create`: checks entitlement, creates one Razorpay order per order, claims the id conditionally.
2. Browser `verify`: signature, then asks Razorpay for the payment; only `captured` confirms.
3. Webhook: verifies raw body, records `WebhookEvent`, dispatches, marks processed; failures return 500 for retry.
4. Both use `confirmOrderPaid`: matches Razorpay order id, amount and INR; one winner sends the receipt.
5. Payment for a cancelled order becomes `LATE_PAID`, the order stays cancelled, the store is mailed.

## 3. Order states (`src/lib/order-state.ts`)

```mermaid
stateDiagram-v2
  PENDING --> CONFIRMED
  PENDING --> CANCELLED
  CONFIRMED --> IN_PRODUCTION
  CONFIRMED --> PACKED
  CONFIRMED --> SHIPPED
  CONFIRMED --> DELIVERED
  CONFIRMED --> CANCELLED
  IN_PRODUCTION --> CONFIRMED
  IN_PRODUCTION --> PACKED
  IN_PRODUCTION --> SHIPPED
  IN_PRODUCTION --> DELIVERED
  IN_PRODUCTION --> CANCELLED
  PACKED --> IN_PRODUCTION
  PACKED --> SHIPPED
  PACKED --> DELIVERED
  PACKED --> CANCELLED
  SHIPPED --> PACKED
  SHIPPED --> DELIVERED
```

Customers may cancel from `PENDING` and `CONFIRMED`; the system (expiry) from `PENDING`. `DELIVERED` and `CANCELLED` are final. Cancellation restocks in the same transaction; a paid order becomes `REFUND_PENDING` (partly refunded: ISSUE-005).

## 4. Unpaid order expiry (`src/lib/order-expiry.ts`)

Daily cron (ISSUE-003) → bearer secret → online orders `PENDING` older than 60 minutes → ask Razorpay → release only if no live payment → `transitionOrder` with guard. Up to 200 per run; unclear answers keep the hold. See SUG-009.

## 5. Refunds

Reserve under `SELECT … FOR UPDATE` → commit → call Razorpay → `accepted`, `rejected` or `unknown`. Unknown, 408, 429 and 5xx stay `PENDING` with the amount held. Manual refunds require a reference. Webhooks reconcile by refund id, then notes, then payment id.

## 6. Returns

`REQUESTED → APPROVED | REJECTED`, `APPROVED → RECEIVED | CLOSED`, `RECEIVED → CLOSED`. Window: 7 days from delivery. Partial unique indexes allow one open and one ever-received return per order. Restock only on the winning receive, if the admin chooses.

## 7. Account lifecycle

Sign-in (see [SECURITY_ARCHITECTURE](SECURITY_ARCHITECTURE.md)) → database session → guest bag and wishlist merged. Deletion locks the user row, blocks on open orders or returns, detaches orders, deletes personal rows.

## 8. Catalogue administration

Create as draft → upload photographs one request each (sniffed JPEG, PNG, WebP; 4 MB; 8 per piece) → publish. Full edit guards stock with `expectedStock`; the quick list edit does not (SUG-006). Pieces are archived, not deleted.

## 9. Integrations

| Service | Use | If absent or failing |
|---|---|---|
| Razorpay | Orders, payment lookup, refunds, webhooks | Online option hidden unless all three variables set; refunds unclear stay pending |
| SMTP | Magic links, order and store mail | Store mail previews in the log outside production; send failures logged, never thrown |
| Upstash | Shared rate limits, assistant daily budget | Per-instance limiter; assistant budget fails closed |
| Anthropic | Assistant answers, opt-in with daily cap | Written answers |
| Google | Sign-in | Button not offered |
| Error webhook | Redacted error lines | Errors only logged |
| Vercel Analytics | Opt-in, honours DNT and GPC | Not loaded |

## 10. Concurrency and failure handling

| Risk | Control |
|---|---|
| Double submit | Unique `Order.idempotencyKey`, replay checks |
| Two admins | Conditional claims on prior status |
| Webhook redelivery | Unique `(provider, eventId)` plus idempotent handlers |
| Competing image uploads | [DOCUMENTED] product row lock (`CLAUDE.md`; file not read in full) |
| Slow mail | [INFERRED] mail is awaited inside the request and no SMTP timeout is configured |

## 11. Scaling

[INFERRED] Serverless instances scale horizontally; the database connection pool (pooled URL) is the main limit. Product photographs stored as database bytes will grow database size and backup time with the catalogue. No load test was found or run.
