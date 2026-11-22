# Runbook: backing up and restoring the database

The store's irreplaceable data is in one PostgreSQL database: orders and their
snapshots, customer accounts and addresses, the catalogue (one-of-one pieces),
commission requests with their reference images (stored as bytes), reviews and
the journal. Everything else is rebuilt from the repository.

This runbook says what protects that data, how to take your own copy, how to
restore it, and how to prove the restore worked. Read it **before** you need it.

## What is and is not confirmed

| Item | Status |
| --- | --- |
| Neon's point-in-time restore window on **your** plan | **Not known from the repository.** Open the Neon console → your project → **Backup & Restore** (or **Branches → Restore**) and write the window here: `______`. The free plan's history is short; a paid plan's is longer. Decide whether that is enough for a store that holds orders |
| A logical dump (`pg_dump`) taken and stored away from Neon | Procedure below. Nothing runs it automatically |
| The dump and restore commands below | **Not verified.** The development machine this was written on has no `pg_dump`, `psql` or `pg_restore` (the embedded Postgres used for local development ships the server only), so no drill was run and none was simulated. The commands are standard PostgreSQL client usage; run the drill in section 5 once before launch and record the result |
| Who is alerted when a restore is needed | **Not configured.** Decide who, and record it here: `______` |

Do not treat the first row as done until the window is written in.

## Who does what

- **Owner of the Neon account:** confirms the restore window, holds the
  credentials, takes the monthly dump, runs a restore drill once before launch
  and after any plan change.
- **Whoever ships code:** never runs `prisma migrate reset`, `db:reset`,
  `db:push --force-reset` or the development seed (`npm run db:seed`) against a
  production URL. The development seed refuses a non-local host, but that is a
  safety net, not a licence.

## 1. Restore from Neon's history (the fast path)

Use this for "we deleted something an hour ago".

1. Neon console → the production **branch** → **Restore**.
2. Choose a timestamp **before** the damage. Neon restores the branch in place,
   or to a new branch if you tick that option. **Prefer a new branch**: it
   leaves the damaged data intact while you compare.
3. Point a scratch copy of the app at the restored branch (its **direct**
   connection string) and look: the latest order number, the product count.
4. Only when satisfied, swap `DATABASE_URL` and `DIRECT_DATABASE_URL` in Vercel
   (Production) to the restored branch and redeploy, or restore in place.

Orders placed between the restore point and now are **lost from the database**.
Their confirmation emails and Razorpay's dashboard are the record; reconcile by
hand.

## 2. Take your own logical dump (the independent copy)

Do this monthly, and before any risky migration. It needs the PostgreSQL client
tools (`pg_dump`, `psql`, `pg_restore`), version 16 or newer.

Use the **direct** (unpooled) connection string. A pooler cannot run a dump.

```bash
pg_dump "<production-direct-url>" \
  --format=custom --no-owner --no-privileges \
  --file="svl-$(date +%Y-%m-%d).dump"
```

Store the file somewhere that is **not** the same account as the database: an
encrypted drive or a different cloud account. It contains customer names,
addresses, phone numbers and email addresses, so treat it as personal data:
encrypt it, restrict who can open it, and delete old copies. The privacy page
promises nothing about backups, so keep this list short.

## 3. Restore a dump into a scratch database

Never restore over production as a first move.

```bash
# 1. A scratch database (or a Neon branch) that is NOT production
createdb -h <host> -U <user> svl_restore_check

# 2. Restore
pg_restore --no-owner --no-privileges --exit-on-error \
  -d "<scratch-direct-url>" svl-2026-11-21.dump
```

## 4. Prove the restore worked

A restore that "finished without errors" has not been proven. Compare against
the source:

```sql
-- Run on BOTH databases; every number must match (allowing for orders placed
-- after the dump was taken, if you compare against live).
SELECT 'Product' AS t, count(*) FROM "Product"
UNION ALL SELECT 'Order',         count(*) FROM "Order"
UNION ALL SELECT 'OrderItem',     count(*) FROM "OrderItem"
UNION ALL SELECT 'User',          count(*) FROM "User"
UNION ALL SELECT 'Address',       count(*) FROM "Address"
UNION ALL SELECT 'Review',        count(*) FROM "Review"
UNION ALL SELECT 'CommissionRequest', count(*) FROM "CommissionRequest"
UNION ALL SELECT 'CommissionReference', count(*) FROM "CommissionReference"
UNION ALL SELECT 'WebhookEvent',  count(*) FROM "WebhookEvent";

-- The newest order, and that migrations are all recorded.
SELECT number, status, "placedAt" FROM "Order" ORDER BY "placedAt" DESC LIMIT 1;
SELECT migration_name FROM _prisma_migrations ORDER BY finished_at;

-- Stock must never be negative (a CHECK constraint enforces it).
SELECT count(*) FROM "Product" WHERE stock < 0;
```

Then run the app against the scratch database and open the shop, one product,
and `/admin/orders`.

## 5. A restore drill, and what to record

Once before launch, do sections 2 to 4 end to end against Neon (restore into a
**Neon branch**, not production) and write down below: the date, who ran it, how
long it took, and whether every count matched. If you have not done this, the
backup is a hope, not a backup.

Install the client tools first: on Windows the PostgreSQL installer's "Command
Line Tools" option, or `choco install postgresql`; on macOS `brew install
libpq`.

| Date | By | Source | Time taken | Counts matched |
| --- | --- | --- | --- | --- |
| | | | | |

## After any restore

- Run `npx prisma migrate status` against the restored database. A restore from
  before a migration needs the migration re-applied (`npm run db:deploy`).
- Check `/api/health` returns `{"ok":true}`.
- Look for orders that were `PENDING` online at the restore point: their
  payments may have succeeded afterwards, and the Razorpay webhook will
  redeliver or the dashboard will show them.
- Write down what happened.
