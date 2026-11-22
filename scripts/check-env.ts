/**
 * Fails the build of a live production deployment whose configuration is
 * unsafe. First step of `npm run build`.
 *
 * Does nothing unless VERCEL_ENV=production, so local builds, CI and Vercel
 * previews are unaffected. Prints each problem with the variable's name and
 * what to do, never a value.
 */

import { isProductionDeployment } from '../src/lib/env';
import { assertProductionEnv } from '../src/lib/env-production';

if (!isProductionDeployment()) {
  console.log('[check-env] not a production deployment; skipping.');
} else {
  try {
    assertProductionEnv();
    console.log('[check-env] production configuration looks sound.');
  } catch (error) {
    console.error(`\n[check-env] ${error instanceof Error ? error.message : error}\n`);
    process.exit(1);
  }
}
