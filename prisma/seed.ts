/**
 * Local-development seed: wipe everything, then write the reference data, the
 * sample catalogue and an admin. `npm run db:seed`, `npm run setup`,
 * `npm run db:reset`.
 *
 * DESTRUCTIVE. It deletes products, orders, carts, reviews and enquiries first,
 * and refuses to run against a non-local host. For a real database use
 * `npm run db:seed:reference`, which only ever adds what is missing.
 */

import { PrismaClient } from '@prisma/client';
import { ensureAdmin, seedReference, seedSampleProducts } from './seed-lib';

const prisma = new PrismaClient();
const log = (line: string) => console.log(line);

function assertLocalDatabase() {
  let host = '';
  try {
    host = new URL(process.env.DATABASE_URL ?? '').hostname;
  } catch {
    throw new Error('DATABASE_URL is not set or not a valid URL.');
  }
  const local = ['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal', 'postgres'];
  if (!local.includes(host) && process.env.SEED_ALLOW_REMOTE_RESET !== '1') {
    throw new Error(
      `Refusing to wipe "${host}": the full seed deletes orders, products and carts. ` +
        `Use \`npm run db:seed:reference\` for a real database, or set ` +
        `SEED_ALLOW_REMOTE_RESET=1 if this is a disposable remote database.`,
    );
  }
}

async function main() {
  assertLocalDatabase();
  console.log('Seeding Sri Vijaya Lakshmi Fine Kalamkari Arts (development, destructive)…');

  // Order matters: children before parents.
  // Refunds and returns restrict the deletion of their order (they are financial
  // records), so they go first. This seed is development-only and local-only.
  await prisma.refund.deleteMany();
  await prisma.returnRequest.deleteMany();
  await prisma.orderEvent.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.wishlistItem.deleteMany();
  await prisma.review.deleteMany();
  await prisma.productMotif.deleteMany();
  await prisma.product.deleteMany();
  await prisma.motif.deleteMany();
  // After products: the join rows go with the pieces, by cascade.
  await prisma.dye.deleteMany();
  await prisma.fabric.deleteMany();
  await prisma.category.deleteMany();
  await prisma.blogPost.deleteMany();
  await prisma.enquiry.deleteMany();
  await prisma.commissionRequest.deleteMany();

  await seedReference(prisma, log);
  await seedSampleProducts(prisma, log);
  await ensureAdmin(prisma, process.env.SEED_ADMIN_EMAIL || 'admin@example.com', log);

  console.log('Done.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
