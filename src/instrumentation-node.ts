/**
 * The Node.js half of `instrumentation.ts`.
 *
 * Separate so the edge runtime — which Next also builds the instrumentation file
 * for, and which the middleware shares — never bundles it. The entry file only
 * reaches this behind a positive `NEXT_RUNTIME === 'nodejs'` branch, which the
 * bundler can resolve at build time and strip from the edge build.
 */

import { assertProductionEnv } from '@/lib/env-production';
import { reportError } from '@/lib/report-error';
import { site } from '@/content/site';

/** Refuse to start a live production deployment whose configuration is unsafe. */
export function registerNode() {
  assertProductionEnv(process.env, site.business, { prelaunch: site.prelaunch });
}

export type RequestInfo = { path: string; method: string };
export type ErrorContext = { routerKind: string; routePath: string; routeType: string };

export function reportRequestError(error: unknown, request: RequestInfo, context: ErrorContext) {
  // The query string can carry an email address (order tracking), so only the
  // path is reported.
  reportError(error, {
    source: 'server',
    path: request.path.split('?')[0],
    method: request.method,
    route: context.routePath,
    routeType: context.routeType,
  });
}
