'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * Entrance reveal, built on IntersectionObserver rather than GSAP.
 *
 * Reasoning: this component appears dozens of times per page. A ScrollTrigger
 * per instance would mean dozens of scroll-linked calculations for what is a
 * one-shot fade — IntersectionObserver costs nothing until it fires, and
 * disconnects itself afterwards. GSAP is reserved for the genuinely
 * scroll-*linked* work on /process, where its scrubbing is actually needed.
 *
 * Content is visible by default and the animation removes-then-restores it, so
 * it is never hidden if JavaScript fails, and never hidden at all under
 * reduced motion.
 *
 * One observer serves every instance, and nothing here reads layout. The
 * earlier version called `getBoundingClientRect()` in each instance's effect to
 * decide whether it was above the fold; every call came straight after the
 * previous instance had written its inline styles, so each one forced a
 * synchronous layout of the whole page — dozens per page, on the main thread,
 * before the page could respond. The observer's first callback carries the
 * same answer without the reflow: an element that is already in view is left
 * alone, and one that is not is hidden (it is off-screen, so nobody sees it
 * happen) and revealed when it arrives.
 */

/**
 * `style` is the original behaviour: the observer writes opacity and transform
 * inline. `mark` writes nothing but a `data-reveal` attribute — `armed` while
 * the element waits below the fold, `in` once it arrives — and leaves the
 * motion to CSS in `globals.css` (the kalam rule, the heading rise, the cloth
 * fill, the register rule). Both share this one observer and the same rule: an
 * element already in view on first paint is never touched.
 */
type Armed = { delay: number; distance: number; hidden: boolean; kind: 'style' | 'mark' };
const pending = new WeakMap<Element, Armed>();
let shared: IntersectionObserver | null = null;

/**
 * Elements currently hidden and waiting to arrive.
 *
 * An observer only reports a *change* in intersection. An element that goes
 * from below the viewport to above it between two frames — the End key, an
 * anchor jump, scroll restoration on Back, a programmatic `scrollTo` under
 * Lenis — never intersects, so the observer never tells us, and it would stay
 * hidden for good. While anything is hidden, one passive, frame-throttled
 * scroll check reveals whatever has already passed above the viewport. It
 * detaches itself as soon as nothing is waiting.
 */
const waiting = new Set<HTMLElement>();
let sweepFrame = 0;

function show(el: HTMLElement, state: Armed) {
  if (state.kind === 'mark') {
    el.dataset.reveal = 'in';
  } else {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0) scale(1)';
  }
}

function settle(el: HTMLElement) {
  pending.delete(el);
  waiting.delete(el);
  shared?.unobserve(el);
  if (waiting.size === 0) window.removeEventListener('scroll', onScroll);
}

function onScroll() {
  if (sweepFrame) return;
  sweepFrame = requestAnimationFrame(() => {
    sweepFrame = 0;
    // Read every position first, then write: no forced layout between them.
    const passed = [...waiting].filter((el) => el.getBoundingClientRect().bottom < 0);
    for (const el of passed) {
      const state = pending.get(el);
      if (state) show(el, state);
      settle(el);
    }
  });
}

function hide(el: HTMLElement, state: Armed) {
  state.hidden = true;
  if (waiting.size === 0) window.addEventListener('scroll', onScroll, { passive: true });
  waiting.add(el);

  if (state.kind === 'mark') {
    // Below the fold: hand the element to CSS. Nobody sees this happen.
    el.dataset.reveal = 'armed';
    return;
  }
  /*
    A rise and a very slight settle.

    The scale is 0.988 — small enough that nobody can name it and large
    enough that the block reads as arriving rather than as appearing. It
    matters most on a phone, where the page is a single stacked column
    and a pure fade at twenty pixels is easy to scroll straight past
    without the eye registering that a new section has started. Anything
    more than a percent and a half turns a page of a dozen of these into
    a slideshow.
  */
  el.style.opacity = '0';
  el.style.transform = `translateY(${state.distance}px) scale(0.988)`;
  el.style.transition =
    `opacity 0.7s cubic-bezier(0.22,1,0.36,1) ${state.delay}s, ` +
    `transform 0.7s cubic-bezier(0.22,1,0.36,1) ${state.delay}s`;
}

function observer(): IntersectionObserver {
  shared ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const state = pending.get(el);
        if (!state) {
          shared?.unobserve(el);
          continue;
        }
        if (entry.isIntersecting) {
          // Above the fold on first paint: leave it exactly as rendered.
          if (state.hidden) show(el, state);
          settle(el);
        } else if (!state.hidden) {
          // Only hide what is still entirely *below* the screen. One already
          // scrolled past (a restored position, a deep link) will never
          // arrive, and one peeking into the bottom strip the root margin
          // trims is visible — both are left exactly as rendered.
          if (entry.boundingClientRect.top >= window.innerHeight) hide(el, state);
          else settle(el);
        }
      }
    },
    // Fire slightly before the element is fully in view, so it has finished
    // arriving by the time the reader's eye reaches it.
    { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
  );
  return shared;
}

/** Stop tracking an element that unmounted before it arrived. */
function release(el: HTMLElement) {
  pending.delete(el);
  waiting.delete(el);
  shared?.unobserve(el);
  if (waiting.size === 0) window.removeEventListener('scroll', onScroll);
}


export function RevealOnScroll({
  children,
  className,
  delay = 0,
  /** Distance travelled, in px. Kept small — this is punctuation, not a stunt. */
  distance = 20,
  as: Tag = 'div',
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  distance?: number;
  as?: 'div' | 'section' | 'li' | 'article';
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    pending.set(el, { delay, distance, hidden: false, kind: 'style' });
    const io = observer();
    io.observe(el);
    return () => release(el);
  }, [delay, distance]);

  return (
    <Tag ref={ref as never} className={cn(className)}>
      {children}
    </Tag>
  );
}

/**
 * The attribute-only twin of `RevealOnScroll`, on the same shared observer.
 *
 * It sets `data-reveal="armed"` on an element that starts below the fold and
 * `data-reveal="in"` when it arrives; everything that moves is CSS keyed on
 * that attribute (see "Phase 1 motion" in `globals.css`). Without JavaScript,
 * above the fold, or under reduced motion the attribute is never set, so the
 * element simply renders in its final state — nothing is ever hidden by
 * default.
 *
 * `style` is passed through so a list can stagger its items with a
 * `--reveal-i` custom property.
 */
export function RevealMark({
  children,
  className,
  style,
  as: Tag = 'div',
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  as?: 'div' | 'section' | 'li' | 'span';
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    pending.set(el, { delay: 0, distance: 0, hidden: false, kind: 'mark' });
    const io = observer();
    io.observe(el);
    return () => release(el);
  }, []);

  return (
    <Tag ref={ref as never} className={cn(className)} style={style}>
      {children}
    </Tag>
  );
}
