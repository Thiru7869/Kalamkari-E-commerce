/**
 * The demonstration catalogue, on top of existing reference data. For
 * development and staging only: never run it against production, where the
 * pieces are placeholders with synthetic images.
 *
 *   npm run db:seed:sample
 */

import { PrismaClient } from '@prisma/client';
import { seedSampleProducts } from './seed-lib';

const prisma = new PrismaClient();

seedSampleProducts(prisma, (line) => console.log(line))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
