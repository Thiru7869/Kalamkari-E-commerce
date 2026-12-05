# Database Architecture

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named tech lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: with every migration.
Related: [SYSTEM_DESIGN](SYSTEM_DESIGN.md) · [BACKUP_REGISTER](BACKUP_REGISTER.md) · schema: [`prisma/schema.prisma`](../prisma/schema.prisma)

The schema file is the source of truth for columns. Statements are IMPLEMENTED (code inspection) unless labelled; the state of any real database is UNVERIFIED.

## Store

PostgreSQL in all environments, via Prisma 6. `DATABASE_URL` (pooled) for queries; `DIRECT_DATABASE_URL` for migrations. No native enums, arrays or JSON columns; lists are newline-delimited text; statuses are text.

## Entities (28)

| Group | Models |
|---|---|
| Identity | User, Account, Session, VerificationToken |
| Catalogue | Category, Fabric, Motif, Dye, Product, ProductImage, ProductMotif, ProductDye, Review |
| Shopping | Cart, CartItem, WishlistItem, Address |
| Orders and money | Order, OrderItem, OrderEvent, Refund, ReturnRequest, WebhookEvent |
| Content and contact | BlogPost, Enquiry, NewsletterSubscriber |
| Retired feature | CommissionRequest, CommissionReference |

```mermaid
erDiagram
  User ||--o{ Order : places
  User ||--o| Cart : has
  Cart ||--o{ CartItem : holds
  Product ||--o{ CartItem : in
  Product ||--o{ ProductImage : has
  Product }o--|| Category : in
  Order ||--o{ OrderItem : snapshots
  Order ||--o{ OrderEvent : logs
  Order ||--o{ Refund : money_back
  Order ||--o{ ReturnRequest : returns
  ReturnRequest ||--o{ Refund : may_fund
```

## Integrity

| Rule | Mechanism |
|---|---|
| Money | Integer paise |
| One order per submission | Unique `Order.idempotencyKey` |
| One webhook row per event | Unique `(provider, eventId)` |
| One review per user per product | Unique `(productId, userId)` |
| Refund positive, known status, manual has reference | Check constraints |
| One open and one received return per order | Partial unique indexes |
| Orders with refunds or returns cannot be deleted | `ON DELETE RESTRICT` |
| Non-negative stock, prices, totals; known order status | Check constraints; later set `NOT VALID` (SUG-017) |
| Order history survives edits | Address and line snapshots |

## Indexes (declared in schema)

Product by category and status, fabric, featured, price, creation; Order by user, status, date, email, Razorpay id; Refund and ReturnRequest by order and status; image by product and position. Query plans were not analysed. [INFERRED] `contains` searches with `mode: 'insensitive'` will scan; acceptable at catalogue size, untested.

## Migrations

`0_init`, `20260811101614_add_dye_facet`, `20261118000000_phase1_integrity`, `20261121130904_product_images`, `20261121200000_refunds_returns`, `20261121210000_return_received_once`, `20261121211000_protect_refund_history`, `20261129120000_order_status_checks`.

Applied by `prisma migrate deploy` during `npm run build`, so every deployment migrates. Never edit an applied migration. `0_init`, the dye migration and the product-image migration were not read in this analysis.

## Seeds

`db:seed` wipes (local hosts only), `db:seed:reference` is additive and production-safe, `db:seed:sample` adds demonstration pieces ([DOCUMENTED]; of the seed code only the remote-host refusal in `prisma/seed.ts` was inspected).

## Sensitive fields

| Data | Tables |
|---|---|
| Names, emails, phones, addresses | User, Address, Order, Enquiry, CommissionRequest |
| Tokens | Account (OAuth tokens), Session, VerificationToken |
| Uploaded files | CommissionReference |
| Payment references (no card data) | Order, Refund |

[IMPLEMENTED] No column-level encryption is defined in the schema. [ASSUMPTION] Encryption at rest is provided by the database host; confirm in the Neon console.

## Retention

Account deletion detaches orders and commission requests and deletes personal rows (`src/lib/account-data.ts`). [INFERRED from a search] No pruning job exists for other tables (ISSUE-002, SUG-008, SUG-016).
