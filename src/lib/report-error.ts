import { log, type LogFields } from '@/lib/log';

/**
 * The one place an unexpected error is reported.
 *
 * Today that is a structured `level=error` line, which Vercel's log search and
 * any log drain can alert on. It is the single seam for an error-tracking
 * service: wire a vendor in here (server side only, so the browser bundle does
 * not grow) and every caller, the request hook and the client-error route,
 * gains it without being touched.
 */
export function reportError(error: unknown, context: LogFields = {}): void {
  log.error('error.unhandled', { ...context, error });
}
