/**
 * Fails the build of a live production deployment whose configuration is
 * unsafe. First step of `npm run build`.
 *
 * Does nothing unless VERCEL_ENV=production, so local builds, CI and Vercel
 * previews are unaffected. Prints each problem with the variable's name and
 * what to do, never a value.
 */

import { isProductionDeployment } from '../../src/lib/env';
import { assertProductionEnv } from '../../src/lib/env-production';
import { site } from '../../src/content/site';

if (!isProductionDeployment()) {
  console.log('[check-env] not a production deployment; skipping.');
} else {
  try {
    assertProductionEnv(process.env, site.business, { prelaunch: site.prelaunch });
    console.log('[check-env] no blocking production problems.');
  } catch (error) {
    console.error(`\n[check-env] ${error instanceof Error ? error.message : error}\n`);
    process.exit(1);
  }
}
