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
| Scripts for dump, restore and verification | `scripts/ops/` (`npm run ops:backup`, `ops:restore-verify`, `ops:backup-drill`). The verifier compares every table's row count **and** a content fingerprint (bytes columns included), and its own ability to detect a difference was checked on 2026-11-29 |
| A dump-and-restore drill | **Not yet run successfully.** The development machine has no PostgreSQL client tools (the embedded Postgres ships the server only), so `npm run ops:backup-drill` stops before the dump and says `DRILL NOT RUN`. Nothing was simulated. Install the client tools (section 5) and run it; then run section 5 against Neon |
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
tools (`pg_dump`, `pg_restore`), **at least the server's major version** (18 for
local development; check Neon's under the project's settings). If they are not
on `PATH`, set `PG_BIN` to their folder.

Use the **direct** (unpooled) connection string. A pooler cannot run a dump, and
the script refuses one.

```bash
npm run ops:backup -- --url "<production-direct-url>" --out "backups/svl-$(date +%Y-%m-%d).dump"
```

It is read-only on the source, refuses to overwrite a file, and never prints the
URL. The equivalent by hand:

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
npm run ops:restore-verify -- --dump backups/svl-2026-11-21.dump   --target "<EMPTY scratch-direct-url>" --source "<url the dump came from>" --confirm-scratch
```

It refuses a target that already has tables or equals the source, restores with
`--exit-on-error`, and then runs the section 4 comparison on every table. Compare
against a source that has not changed since the dump (a Neon branch made at the
same moment), or live tables will differ by the orders placed since. By hand:

```bash
# 1. A scratch database (or a Neon branch) that is NOT production
createdb -h <host> -U <user> svl_restore_check

# 2. Restore
pg_restore --no-owner --no-privileges --exit-on-error \
  -d "<scratch-direct-url>" svl-2026-11-21.dump
```

## 4. Prove the restore worked

A restore that "finished without errors" has not been proven.
`node scripts/ops/db-verify.mjs --source <url> --target <url>` compares the row
count and an md5 content fingerprint of every table. The manual spot checks:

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
Line Tools" option, or the EDB "binaries" zip (set `PG_BIN` to its `pgsql/bin`);
on macOS `brew install libpq`.

Rehearse locally first, with nothing real involved:

```bash
npm run ops:backup-drill
```

It starts its own throwaway PostgreSQL, migrates and seeds it, adds a commission
with picture bytes and Telugu text, dumps, restores into an empty database and
compares every table. It prints `DRILL PASSED`, `DRILL FAILED`, or `DRILL NOT RUN`
(exit 3) when the client tools are missing.

| Date | By | Source | Time taken | Counts matched |
| --- | --- | --- | --- | --- |
| 2026-11-29 | Claude Code (local) | throwaway embedded DB (`ops:backup-drill`) | — | **Not run**: no client tools on the machine. Verifier self-check passed |
| | | | | |

## After any restore

- Run `npx prisma migrate status` against the restored database. A restore from
  before a migration needs the migration re-applied (`npm run db:deploy`).
- Check `/api/health` returns `{"ok":true}`.
- Look for orders that were `PENDING` online at the restore point: their
  payments may have succeeded afterwards, and the Razorpay webhook will
  redeliver or the dashboard will show them.
- Write down what happened.
