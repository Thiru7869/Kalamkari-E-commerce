/**
 * Structured logging: one JSON object per line.
 *
 *   log.info('checkout.placed', { order: 'SVL-1042', total: 450000 });
 *   log.error('webhook.rejected', { reason: 'bad-signature' });
 *
 * Vercel and every log drain index JSON lines by field, so an alert can be
 * "level=error AND event starts with webhook." instead of a regular expression
 * over prose.
 *
 * **What may not be logged.** Email addresses, phone numbers, postal addresses,
 * names, tokens, secrets, cookies and request bodies. Order numbers and
 * internal ids are fine; they identify a record without identifying a person.
 * This is enforced rather than hoped for: fields whose *name* looks sensitive
 * are replaced, and string values that *look* like an email address are
 * replaced, wherever they occur in the object. It is a net under careless
 * calls, not permission to pass PII — do not.
 *
 * Free of `server-only` so the edge middleware can use it; it has no imports.
 */

type Level = 'debug' | 'info' | 'warn' | 'error';

export type LogFields = Record<string, unknown>;

const REDACTED = '[redacted]';

/** Field names whose value is replaced whatever it holds. */
const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|signature|api[-_]?key|e-?mail|phone|mobile|address|line[12]|postal|pincode|name$|body|payload|card|cvv|otp/i;

/** An email address anywhere inside a string. */
const EMAIL_IN_TEXT = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** `password=hunter2`, `token: abc` and similar, inside an error message. */
const SECRET_IN_TEXT = /\b(pass(?:word)?|pwd|secret|token|api[-_]?key|authorization)(\s*[=:]\s*)\S+/gi;

/** `postgresql://user:password@host` credentials. */
const URL_CREDENTIALS = /(\w+:\/\/)[^\s/@:]+:[^\s/@]+@/g;

const MAX_DEPTH = 4;
const MAX_STRING = 500;

function clean(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    const redacted = value
      .replace(URL_CREDENTIALS, `$1${REDACTED}@`)
      .replace(SECRET_IN_TEXT, `$1$2${REDACTED}`)
      .replace(EMAIL_IN_TEXT, REDACTED);
    return redacted.length > MAX_STRING ? `${redacted.slice(0, MAX_STRING)}…` : redacted;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return serialiseError(value, depth, seen);
  if (typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (typeof value === 'object') {
    if (depth >= MAX_DEPTH) return '[truncated]';
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    if (Array.isArray(value)) return value.slice(0, 20).map((v) => clean(v, depth + 1, seen));
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) ? REDACTED : clean(v, depth + 1, seen);
    }
    return out;
  }
  return undefined;
}

function serialiseError(error: Error, depth: number, seen: WeakSet<object>) {
  const digest = (error as Error & { digest?: string }).digest;
  return {
    name: error.name,
    // A message can quote a value back (a Prisma error repeats the offending
    // row's data), so it goes through the same string cleaning.
    message: clean(error.message, depth + 1, seen),
    ...(digest ? { digest } : {}),
    // Frames only. The first line of a stack repeats the message, which would
    // bypass the cleaning above; file paths and line numbers are the useful part.
    stack: error.stack
      ? error.stack
          .split('\n')
          .filter((line) => /^\s+at\s/.test(line))
          .slice(0, 8)
          .join('\n')
      : undefined,
  };
}

/** Builds the single line that would be written. Exported so tests can read it. */
export function formatLogLine(level: Level, event: string, fields: LogFields = {}): string {
  const seen = new WeakSet<object>();
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    body[k] = SENSITIVE_KEY.test(k) ? REDACTED : clean(v, 0, seen);
  }
  try {
    // Reserved keys last, so a field called `level` or `event` cannot overwrite them.
    return JSON.stringify({ ...body, level, event, time: new Date().toISOString() });
  } catch {
    return JSON.stringify({ level, event, time: new Date().toISOString(), logError: 'unserialisable fields' });
  }
}

function write(level: Level, event: string, fields?: LogFields) {
  const line = formatLogLine(level, event, fields);
  // stderr for warn and error so a platform that splits streams can alert on it.
  // The edge runtime has no process streams, so fall back to the console there.
  const toStderr = level === 'error' || level === 'warn';
  // Read by key: the edge bundle is scanned for `process.stdout`, which warns at
  // build even though this path is guarded.
  const stream = globalThis.process?.[toStderr ? 'stderr' : 'stdout'];
  if (typeof stream?.write === 'function') {
    stream.write(`${line}\n`);
  } else if (toStderr) {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const log = {
  debug: (event: string, fields?: LogFields) => {
    if (process.env.NODE_ENV !== 'production') write('debug', event, fields);
  },
  info: (event: string, fields?: LogFields) => write('info', event, fields),
  warn: (event: string, fields?: LogFields) => write('warn', event, fields),
  error: (event: string, fields?: LogFields) => write('error', event, fields),
};
