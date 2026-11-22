/**
 * Sends a browser-side error to /api/client-error, where it is logged with the
 * server's own errors. Used by the two error boundaries.
 *
 * Fire-and-forget and never throws: reporting a failure must not become the
 * next failure. Only the message, digest and path go. The path excludes the
 * query string, which can carry an email address on order tracking.
 */
export function reportClientError(
  error: Error & { digest?: string },
  boundary: 'route' | 'global',
): void {
  if (process.env.NODE_ENV !== 'production') {
    // In development the console is the monitor.
    console.error(`[${boundary} error boundary]`, error);
    return;
  }
  try {
    const body = JSON.stringify({
      message: String(error.message ?? '').slice(0, 500),
      digest: error.digest,
      path: window.location.pathname.slice(0, 200),
      boundary,
    });
    if (typeof navigator.sendBeacon === 'function') {
      if (navigator.sendBeacon('/api/client-error', new Blob([body], { type: 'application/json' }))) return;
    }
    void fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Nothing to do.
  }
}
