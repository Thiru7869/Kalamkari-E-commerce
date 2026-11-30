import { formatLogLine, log, type LogFields } from '@/lib/log';

/**
 * The one place an unexpected error is reported.
 *
 * Always: a structured `level=error` line, which Vercel's log search and any
 * log drain can alert on.
 *
 * Optionally: when `ERROR_WEBHOOK_URL` is set, the same line (already redacted
 * by `formatLogLine`: emails, secrets and connection-string passwords removed)
 * is POSTed to it as `{ "text": "<line>" }`, the shape Slack, Discord-compatible
 * and most chat webhooks accept. Nothing else is sent: no request body, no
 * headers, no user. It is server side only, so the browser bundle does not grow.
 *
 * Guard rails: fire and forget with a 3 s timeout (a slow webhook must never
 * slow a request), at most one post per distinct event name per minute per
 * instance (one failing page can raise hundreds of errors), and a failure to
 * post is logged once and never thrown.
 *
 * Choosing and configuring the destination is the store's decision; with the
 * variable unset this behaves exactly as before.
 */

const WEBHOOK_TIMEOUT_MS = 3000;
const THROTTLE_MS = 60_000;
const lastSent = new Map<string, number>();

function webhookUrl(): string | null {
  const raw = process.env.ERROR_WEBHOOK_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function forward(line: string, key: string) {
  const url = webhookUrl();
  if (!url) return;

  const now = Date.now();
  const previous = lastSent.get(key);
  if (previous !== undefined && now - previous < THROTTLE_MS) return;
  lastSent.set(key, now);
  if (lastSent.size > 200) lastSent.clear();

  void fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: line.slice(0, 3500) }),
    signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  }).catch(() => {
    // Logged without the URL: it is a credential.
    log.warn('error.webhook_failed');
  });
}

export function reportError(error: unknown, context: LogFields = {}): void {
  const fields = { ...context, error };
  log.error('error.unhandled', fields);
  const where = typeof context.path === 'string' ? context.path : typeof context.source === 'string' ? context.source : '';
  forward(formatLogLine('error', 'error.unhandled', fields), `error.unhandled:${where}`);
}
