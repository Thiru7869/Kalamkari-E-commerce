/**
 * The state of an admin list, as it lives in the URL.
 *
 *   /admin/orders?status=SHIPPED&q=svl-4k&page=3
 *
 * Parsed on the server and clamped, so a hand-edited or stale link lands on a
 * real page instead of an error. Pure, so every edge is unit-tested.
 */

export const ADMIN_PAGE_SIZE = 25;
const MAX_PAGE = 10_000;
const MAX_QUERY = 100;

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export type AdminListState = {
  /** A free-text search, trimmed and length-capped; empty when absent. */
  q: string;
  /** Requested page, 1-based, not yet clamped to the number of pages. */
  page: number;
  /** A filter value that was present, for the caller to validate against its own list. */
  filter?: string;
};

export function parseAdminList(params: Params, filterKey?: string): AdminListState {
  const q = (first(params.q) ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);
  const rawPage = first(params.page)?.trim() ?? '';
  const page = /^\d{1,5}$/.test(rawPage) ? Math.min(Math.max(1, Number(rawPage)), MAX_PAGE) : 1;
  const filter = filterKey ? first(params[filterKey])?.trim() || undefined : undefined;
  return { q, page, filter };
}

export type PageWindow = {
  page: number;
  pages: number;
  skip: number;
  take: number;
  /** True when the requested page is past the end and should redirect to `page`. */
  outOfRange: boolean;
};

/** Clamp a requested page to what exists. An empty list still has one page. */
export function pageWindow(requested: number, total: number, pageSize = ADMIN_PAGE_SIZE): PageWindow {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requested), pages);
  return { page, pages, skip: (page - 1) * pageSize, take: pageSize, outOfRange: requested > pages };
}

/** A link to an admin list, omitting defaults so URLs stay short. */
export function adminListHref(
  basePath: string,
  state: { q?: string; page?: number; filter?: { key: string; value?: string } },
): string {
  const query = new URLSearchParams();
  if (state.filter?.value) query.set(state.filter.key, state.filter.value);
  if (state.q) query.set('q', state.q);
  if (state.page && state.page > 1) query.set('page', String(state.page));
  const qs = query.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
