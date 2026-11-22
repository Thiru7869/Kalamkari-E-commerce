/**
 * Turns whatever a browser posts about a Content-Security-Policy violation into
 * a short, safe record.
 *
 * Browsers send two shapes. The older `report-uri` sends one object,
 * `{ "csp-report": { "violated-directive": …, "blocked-uri": … } }`, as
 * `application/csp-report`. The Reporting API (`report-to`) sends an array of
 * `{ type: "csp-violation", body: { effectiveDirective, blockedURL, … } }` as
 * `application/reports+json`. Both are read here.
 *
 * The body is entirely controlled by whoever sent it, so nothing is trusted and
 * nothing is kept whole. A URL is reduced to origin and path: a query string on
 * a page can carry an email address or a token, and the point of the log is to
 * see *which* resource a policy blocked, which an origin answers. Every string
 * is length-capped, and at most `MAX_REPORTS` records come out of one request.
 */

export type CspViolation = {
  /** The directive that was violated, e.g. `script-src-elem`. */
  directive: string;
  /** What was blocked: an origin, or a keyword such as `inline`, `eval`, `data`. */
  blocked: string;
  /** The page it happened on, path only. */
  page: string;
  /** The script or stylesheet that triggered it, origin and path only. */
  source: string | null;
  /** `report` for a report-only policy, `enforce` for an enforcing one. */
  disposition: string;
};

export const MAX_REPORTS = 10;
const MAX_FIELD = 200;

const clip = (value: unknown): string =>
  typeof value === 'string' ? value.slice(0, MAX_FIELD) : '';

/** Origin and path of an absolute URL, or the keyword if it is not one. */
function origin(value: unknown): string {
  const text = clip(value);
  if (!text) return '';
  try {
    const url = new URL(text);
    // `data:` and `blob:` have no useful origin; the scheme is the finding.
    if (url.protocol === 'data:' || url.protocol === 'blob:') return url.protocol.slice(0, -1);
    if (url.protocol === 'about:') return 'about';
    return url.origin;
  } catch {
    // `inline`, `eval`, `self`, `wasm-eval`, or a malformed value. Keep it as a
    // short token; strip anything that is not a plain keyword.
    return /^[a-z-]{1,20}$/i.test(text) ? text : 'unknown';
  }
}

function path(value: unknown): string {
  const text = clip(value);
  if (!text) return '';
  try {
    return new URL(text).pathname;
  } catch {
    return text.split('?')[0].split('#')[0];
  }
}

function sourceOf(value: unknown): string | null {
  const text = clip(value);
  if (!text) return null;
  try {
    const url = new URL(text);
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

function fromLegacy(report: Record<string, unknown>): CspViolation | null {
  const directive = clip(report['effective-directive'] ?? report['violated-directive']).split(' ')[0];
  if (!directive) return null;
  return {
    directive,
    blocked: origin(report['blocked-uri']) || 'unknown',
    page: path(report['document-uri']),
    source: sourceOf(report['source-file']),
    disposition: clip(report['disposition']) || 'unknown',
  };
}

function fromReportingApi(body: Record<string, unknown>): CspViolation | null {
  const directive = clip(body.effectiveDirective ?? body.violatedDirective).split(' ')[0];
  if (!directive) return null;
  return {
    directive,
    blocked: origin(body.blockedURL) || 'unknown',
    page: path(body.documentURL),
    source: sourceOf(body.sourceFile),
    disposition: clip(body.disposition) || 'unknown',
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseCspReports(payload: unknown): CspViolation[] {
  const found: CspViolation[] = [];

  if (Array.isArray(payload)) {
    for (const entry of payload.slice(0, MAX_REPORTS)) {
      if (!isObject(entry) || entry.type !== 'csp-violation' || !isObject(entry.body)) continue;
      const violation = fromReportingApi(entry.body);
      if (violation) found.push(violation);
    }
  } else if (isObject(payload) && isObject(payload['csp-report'])) {
    const violation = fromLegacy(payload['csp-report']);
    if (violation) found.push(violation);
  }

  return found;
}
