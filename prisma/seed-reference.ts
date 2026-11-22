/**
 * Production seed: the reference data and the admin account. No products.
 *
 *   npm run db:seed:reference
 *
 * Safe to run more than once and safe to run against a live database: it
 * creates only what is missing and never edits or deletes an existing row.
 * The catalogue itself is added through /admin.
 *
 * SEED_ADMIN_EMAIL is required, with no fallback. The development seed
 * defaults to admin@example.com, which on a real database would be an admin
 * account for a mailbox nobody owns.
 */

import { PrismaClient } from '@prisma/client';
import { ensureAdmin, seedReference } from './seed-lib';

const prisma = new PrismaClient();
const log = (line: string) => console.log(line);

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('@example.com')) {
    throw new Error(
      'SEED_ADMIN_EMAIL must be set to a real mailbox you can receive a sign-in link at. ' +
        'It becomes the only way into /admin.',
    );
  }

  console.log('Seeding reference data (additive, idempotent)…');
  await seedReference(prisma, log);
  await ensureAdmin(prisma, email, log);
  console.log('Done.');
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
