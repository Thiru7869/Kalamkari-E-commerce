# Frontend Architecture

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named frontend lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when rendering mode, caching, a shared client boundary or a layout rule changes.
Related: [ARCHITECTURE](ARCHITECTURE.md) · [`CLAUDE.md`](../CLAUDE.md) (detailed UI rules and page-by-page behaviour)

Coverage limit: most components were not read. Labels: [README](README.md#evidence-and-status-labels). Runtime behaviour is UNVERIFIED.

## Rendering and caching [IMPLEMENTED: `export const` declarations]

| Setting | Routes |
|---|---|
| `force-dynamic` | Admin pages, API handlers, account export |
| `revalidate = 300` | Product, types, collections, our-story, heritage colours |
| `revalidate = 600` | Journal |
| `revalidate = 3600` | Motif pages, sitemap |
| `revalidate = 86400` | Other heritage pages |
| `dynamicParams = false` | Hidden story pages (`/story/<slug>`, `noindex`) |

[INFERRED] The root layout renders a bag badge inside Suspense, so session-dependent parts stream separately; actual static or dynamic output per route needs a build to confirm.

## Shell (`src/app/layout.tsx`) [IMPLEMENTED]

Theme provider → smooth scroll provider → header, `main`, gated footer, mobile tab bar, cart drawer, floating dock; lazy toaster, service worker registrar, optional analytics. A small inline script hides a dismissed announcement before paint.

## Component areas

`layout`, `home`, `shop`, `types`, `story`, `heritage`, `craft`, `process`, `family`, `cart`, `checkout`, `orders`, `account`, `auth`, `admin`, `assistant`, `forms`, `motion`, `providers`, `ui`.

## State

| Kind | Where |
|---|---|
| Filters, sort, page | URL |
| Bag, wishlist, history, order access | Cookies and database; written only in actions or route handlers |
| Theme, announcement, shelf choice | `localStorage` |
| Forms | `useActionState` with `useRetainedSubmit` [DOCUMENTED] |

## Performance conventions [DOCUMENTED; `bundle-boundaries.test.ts` exists]

GSAP, Lenis and the toaster load lazily; dialogs load on demand; the accordion avoids layout measurement; type pages paginate on the server. No bundle or Lighthouse figure was measured in this analysis.

## Accessibility

[DOCUMENTED] WCAG 2.2 AA, retained focus, no streaming into live regions, 44 px touch targets, reduced-motion handling. Tooling [OBSERVED present]: `audit:contrast`, `audit:ink`, `audit:layout`, a keyboard e2e spec. A screen-reader pass is listed as outstanding in `docs/launch-checklist.md`.

## PWA [DOCUMENTED in the `public/sw.js` header]

Network-first for navigations and API, cache-first for build assets; `/api`, cart, checkout, account, admin and sign-in never cached.

## Risks

- Large client modules (SUG-021).
- The uncommitted quick view and home page changes have not been verified here (SUG-005).
- Restock staleness on timed pages (SUG-015).
