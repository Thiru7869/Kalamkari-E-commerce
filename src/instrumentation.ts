/**
 * Runs once when the server starts, and on every unhandled request error.
 *
 * `register` refuses to start a live production deployment whose configuration
 * is unsafe (see `productionEnvProblems`): a loud failure at deploy time is
 * better than a site that quietly publishes localhost URLs. It does nothing
 * outside the production deployment, and nothing during `next build`.
 *
 * `onRequestError` is Next's hook for errors it catches in server components,
 * route handlers and actions. They would otherwise surface only as a digest on
 * the visitor's screen; this writes the digest, route and method as a
 * structured line that monitoring can alert on.
 *
 * Both are thin: the work is in `instrumentation-node.ts`, behind a positive
 * runtime check so the edge bundle (shared with the middleware) stays small.
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { registerNode } = await import('./instrumentation-node');
    registerNode();
  }
}

export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
) {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { reportRequestError } = await import('./instrumentation-node');
    reportRequestError(error, request, context);
  }
}
