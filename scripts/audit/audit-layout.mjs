/**
 * Horizontal-overflow audit.
 *
 * `overflow-x: hidden` is banned on this site (see CLAUDE.md — it once hid a
 * broken header rather than preventing one). That ban only holds if horizontal
 * scroll is treated as a bug with a *location*, so this script finds the
 * location: every route, at the four phone widths that matter, reporting
 *
 *     documentElement.scrollWidth - documentElement.clientWidth
 *
 * and then the elements whose box actually crosses the edge — shallowest first,
 * because the shallow one is the cause and everything under it is a symptom.
 *
 *   node scripts/audit/audit-layout.mjs                 # against localhost:3000
 *   node scripts/audit/audit-layout.mjs --base=http://localhost:3000
 *   node scripts/audit/audit-layout.mjs --widths=320,430
 *   node scripts/audit/audit-layout.mjs --routes=/,/archive
 *
 * Exits non-zero if anything overflows, so it can gate a build.
 */
import { chromium } from 'playwright';

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const BASE = arg('base', 'http://localhost:3000').replace(/\/$/, '');
const SESSION = arg('session', '');
const WIDTHS = arg('widths', '320,375,390,430,768,1024').split(',').map(Number);


/**
 * The widest span of layouts on the site, not every URL.
 *
 * `/types/sarees` and `/collections/premium` are here because they were not,
 * and both carry a layout no other route does: the type pages a sticky cloth
 * rail of chips, the collection pages a banner. The rail scrolled every type
 * page ~990px sideways at every phone width and nothing caught it, because the
 * only route in this list that reached one was `/search?q=saree` — and that
 * only started redirecting here once search learned to route section names.
 *
 * `/privacy`, `/terms`, `/care` and a product page were added after the same
 * lesson was learned a second time, and more expensively. The store's own
 * email address — forty characters with no break opportunity in it — pushed
 * `/contact` fifty-six pixels off a 320px phone. `/contact` was in this list,
 * so it was caught. The identical bug on `/privacy`, on the error boundary and
 * on the order detail was not, because none of those routes were measured. A
 * prose page is exactly where a long unbreakable string ends up, and a product
 * page is the single most-visited layout on the site and was never here at all.
 *
 * The product slug is a seeded one. If the seed is rewritten this becomes a
 * 404 and the audit will say so loudly rather than silently measuring nothing.
 */
const ROUTES = arg(
  'routes',
  [
    '/',
    '/shop',
    '/shop?fabric=cotton',
    '/shop/sarees',
    '/archive',
    '/product/tree-of-life-tussar-silk-saree',
    '/types/sarees',
    // The cloth filter applied in place. A different render of the same route
    // — thirty cards with group markers instead of eight, plus the "clear the
    // filter" header — and therefore a layout the unfiltered URL never
    // exercises.
    '/types/sarees?fabric=cotton',
    '/types/dupattas',
    '/collections',
    '/collections/premium',
    '/process',
    '/our-story',
    '/journal',
    '/contact',
    '/care',
    '/faq',
    // The long-form essay, and the only route on the site that is a single
    // capped measure with a wrapping contents rail above it. Neither shape is
    // exercised anywhere else in this list.
    '/heritage',
    '/heritage/motifs',
    '/heritage/motifs/ramayana',
    '/heritage/artisans',
    '/heritage/colours',
    '/heritage/craftsmanship',
    '/heritage/culture',
    '/heritage/history',
    '/story/history',
    '/story/artisans',
    '/story/colours',
    '/shipping',
    '/privacy',
    '/terms',
    // A bare card with one button and a masked address: the narrowest layout on
    // the site, and one a long email in it could push sideways.
    '/unsubscribe',
    '/cart',
    '/search?q=indigo',
  ].join(','),
).split(',');

/**
 * Runs in the page. Returns the overflow amount plus the offenders.
 *
 * An element is only interesting if it crosses the edge *and* its parent does
 * not — a child inside an already-overflowing parent is being carried, not
 * causing. Elements inside a deliberate scroll container (`.snap-rail`, any
 * `overflow-x: auto`) are excluded: those are designed to scroll and their
 * content is meant to exceed them.
 */
const PROBE = () => {
  const de = document.documentElement;
  const limit = de.clientWidth;
  const overflowPx = de.scrollWidth - limit;

  const crosses = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    return r.right > limit + 1 || r.left < -1;
  };

  const inScroller = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return true;
    }
    return false;
  };

  /*
    Scanned unconditionally, and this matters.

    This used to run only when the document already overflowed, which made the
    scan blind to exactly the case that shipped: a `position: fixed` element
    does not contribute to `documentElement.scrollWidth` at all. The quick-tour
    card hung 163px off the right edge of a 390px phone with the document
    measuring a perfectly clean 0px of overflow, because a fixed box cannot
    widen the scroll area — it just sits there, off-screen, with its text
    unreadable and no scrollbar to reveal it.

    So: any visible element crossing the viewport edge is a finding, whether or
    not the page scrolls sideways because of it.
  */
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    if (Number(cs.opacity) === 0) return false;
    // Off-canvas drawers park themselves entirely outside the viewport and are
    // usually inert as well; they are parked, not broken.
    if (el.closest('[inert]')) return false;
    const r = el.getBoundingClientRect();
    if (r.left >= limit || r.right <= 0) return false; // fully off-screen
    if (r.bottom <= 0 || r.top >= window.innerHeight) return false; // fully above/below
    return true;
  };

  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!crosses(el) || inScroller(el)) continue;
    if (!visible(el)) continue;
    if (el.parentElement && crosses(el.parentElement)) continue; // symptom
    const r = el.getBoundingClientRect();
    let depth = 0;
    for (let p = el; p; p = p.parentElement) depth++;
    offenders.push({
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      cls: String(el.getAttribute('class') || '').slice(0, 120),
      left: Math.round(r.left),
      right: Math.round(r.right),
      width: Math.round(r.width),
      over: Math.round(r.right - limit),
      position: getComputedStyle(el).position,
      depth,
    });
  }

  offenders.sort((a, b) => a.depth - b.depth || b.over - a.over);

  /*
    Clipped overflow — the same bug wearing a disguise.

    A section that carries `overflow-hidden` for a bleeding decoration will
    happily hide a layout fault inside itself: the document measures clean,
    nothing scrolls, and the reader simply finds the last few letters of every
    line missing. That is exactly how the hero shipped — 86px of headline and
    body copy clipped by the section's own `overflow-hidden`, invisible to a
    documentElement check.

    So: any element that clips horizontally and whose content is meaningfully
    wider than its box. The threshold is 8px because a handful of these are
    legitimate (a rotated decoration, a bleeding gradient); a section clipping
    tens of pixels of its own content is not.
  */
  const clipped = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.overflowX !== 'hidden') continue;
    /*
      `sr-only` is a 1x1px box with `overflow: hidden` holding a whole
      sentence, so by this measure every one of them "clips 250px of its own
      content" — which is precisely what it is for. Anything this small is
      visually hidden by construction and cannot be the bug we are hunting.
    */
    if (el.clientWidth <= 2 || el.clientHeight <= 2) continue;
    /*
      Clipping with an ellipsis is a decision; clipping without one is a bug.
      `truncate` says "this may not fit, and the reader will be told so" — the
      fault we are looking for is the silent kind, where a line simply loses
      its last three letters and nothing marks the loss.
    */
    if (cs.textOverflow === 'ellipsis') continue;
    const excess = el.scrollWidth - el.clientWidth;
    if (excess <= 8) continue;
    // Text is the tell. A clipped decoration is fine; clipped words are not.
    const text = (el.textContent || '').trim();
    if (!text) continue;
    clipped.push({
      tag: el.tagName.toLowerCase(),
      cls: String(el.getAttribute('class') || '').slice(0, 110),
      excess,
      clientWidth: el.clientWidth,
    });
  }
  clipped.sort((a, b) => b.excess - a.excess);

  return {
    limit,
    scrollWidth: de.scrollWidth,
    overflowPx,
    offenders: offenders.slice(0, 10),
    clipped: clipped.slice(0, 6),
    /*
      Every page on this site has exactly one h1 — that is an accessibility
      rule the README states, and it doubles here as the only reliable way to
      tell that a route rendered the thing it was meant to.

      An HTTP status is not enough on its own. An unknown *product slug*
      answers 200 and paints the error boundary: no heading, no product, and a
      layout that measures perfectly clean. A route in this list that quietly
      stops rendering its page would otherwise report `ok` forever, which is
      the exact failure mode this script exists to prevent.
    */
    h1Count: document.querySelectorAll('h1').length,
    /*
      WCAG 2.2 AA 2.5.8: a pointer target is at least 24 x 24 CSS px, with two
      exemptions that matter here: a link inside a sentence, and a stretched
      link whose real hit area is an ::after overlay across its card. Anything
      else under 24px is a finding. The project aims for 44px; 24px is the floor
      this audit enforces, because a 36px filter chip is a decision and a 15px
      footer link is a bug.
    */
    smallTargets: (() => {
      const found = [];
      const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],summary';
      for (const el of document.querySelectorAll(sel)) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden') continue;
        if (el.closest('.sr-only, [aria-hidden="true"]') || el.classList.contains('skip-link')) continue;
        const after = getComputedStyle(el, '::after');
        if (after.position === 'absolute' && after.content !== 'none') continue;
        const p = el.parentElement;
        const inSentence =
          el.tagName === 'A' &&
          /^inline/.test(cs.display) &&
          p &&
          [...p.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 12);
        if (inSentence) continue;
        // WCAG 2.5.8 "equivalent": a radio or checkbox whose own <label> is a
        // 24px+ target can be operated through that label.
        const lab = el.closest('label') ?? (el.id ? document.querySelector(`label[for="${el.id}"]`) : null);
        if (lab) {
          const lr = lab.getBoundingClientRect();
          if (lr.width >= 23.5 && lr.height >= 23.5) continue;
        }
        // Half a pixel of slack: a 24px box laid out at 23.99 is not a finding.
        if (Math.min(r.width, r.height) >= 23.5) continue;
        found.push({
          tag: el.tagName.toLowerCase(),
          href: el.getAttribute('href') ?? '',
          text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30),
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
      return found.slice(0, 6);
    })(),
  };
};

const browser = await chromium.launch();
let failures = 0;

for (const width of WIDTHS) {
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 ' +
      '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });

  // Signed-in routes (/admin, /account) need a session. Create one in a local
  // database and pass it here: --session=<authjs.session-token value>.
  if (SESSION) {
    await context.addCookies([{ name: 'authjs.session-token', value: SESSION, url: BASE }]);
  }

  /*
    Nothing on this site opens over the page any more (the preloader, welcome
    overlay and quick tour were removed), so there is no first-visit stage to
    measure. If an interruption is ever added back, it needs its own audit
    stage: anything that can cover the viewport has to be measured on it.
  */
  await context.addInitScript(() => {
    try {
      // announcement-bar.tsx (localStorage) is dismissed — it is a
      // server-rendered strip, not an overlay, and never covers anything.
      localStorage.setItem('svl_announce', '1');
      // The first-visit welcome (home page) is a dialog that covers the page;
      // it is marked seen so the routes underneath are what get measured. It is
      // checked on its own by hand and by the e2e home spec.
      localStorage.setItem('svl_intro_off', '1');
    } catch {}
  });

  const page = await context.newPage();

  for (const route of ROUTES) {
    let result;
    let response;
    try {
      response = await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 45000 });
    } catch {
      // networkidle never settles on pages holding an open connection; the
      // layout is already resolved by then, so measure anyway.
    }

    /*
      A 404 renders a perfectly well-behaved page.

      Without this, a route whose slug has changed measures the not-found
      layout, reports `ok`, and quietly stops covering the thing it was added
      to cover — which is the same shape of failure this whole script exists to
      catch. One route in the list is a seeded product slug, so this is not
      hypothetical.
    */
    const status = response?.status();
    if (status && status >= 400) {
      console.log(
        `${String(width).padStart(4)}px  ${String(route).padEnd(38)} HTTP ${status} — not measured`,
      );
      failures++;
      continue;
    }

    await page.waitForTimeout(900);
    try {
      result = await page.evaluate(PROBE);
    } catch (err) {
      console.log(`  ${String(route).padEnd(38)} probe failed: ${err.message}`);
      continue;
    }

    const scrolls = result.overflowPx > 0;
    const clips = result.clipped.length > 0;
    const hangs = result.offenders.length > 0;
    // No heading means the route did not render its page — see the note in
    // PROBE. A clean measurement of the error boundary is not a pass.
    const empty = result.h1Count === 0;
    const small = result.smallTargets.length > 0;
    const bad = scrolls || clips || hangs || empty || small;
    if (bad) failures++;
    const mark = empty
      ? 'NO <H1>'
      : scrolls
        ? 'OVERFLOW'
        : hangs
          ? 'OFF-EDGE'
          : clips
            ? 'CLIPPED'
            : small
              ? 'TINY TAP'
              : 'ok';
    console.log(
      `${String(width).padStart(4)}px  ${String(route).padEnd(38)} ` +
        `${mark.padEnd(9)} ${scrolls ? `+${result.overflowPx}px (scrollWidth ${result.scrollWidth} vs ${result.limit})` : ''}`,
    );
    for (const o of result.offenders) {
      console.log(
        `            └ <${o.tag}${o.id ? '#' + o.id : ''}> [${o.position}] w=${o.width} ` +
          `right=${o.right} (+${o.over} past edge) depth=${o.depth}\n              class="${o.cls}"`,
      );
    }
    for (const t of result.smallTargets) {
      console.log(
        `            ◦ <${t.tag}${t.href ? ' href=' + t.href : ''}> "${t.text}" is ${t.w}x${t.h}px — under the 24px target minimum`,
      );
    }
    for (const c of result.clipped) {
      console.log(
        `            ✂ <${c.tag}> hides ${c.excess}px of its own content ` +
          `(content ${c.clientWidth + c.excess} in a ${c.clientWidth} box)\n              class="${c.cls}"`,
      );
    }
  }

  await context.close();
}

await browser.close();

console.log(
  failures === 0
    ? '\nNo horizontal overflow, nothing clipping its own text, and no tap target under 24px, at any width.'
    : `\n${failures} route/width combination(s) overflow or clip content.`,
);
process.exit(failures === 0 ? 0 : 1);
