'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useMediaQuery } from '@/components/layout/use-media-query';
import { cn } from '@/lib/utils';
import type { HeroSlide } from '@/content/home';

/**
 * The hero carousel: one featured piece (or, as a fallback, one category) at a
 * time.
 *
 * It moves to the next piece every `DWELL` ms (4.5s: long enough to read the name and price), with
 * the chosen segment filling as it waits. It stops for good once the visitor
 * moves it themselves (arrow, segment, swipe or wheel); it pauses while it has
 * keyboard focus, is off screen or its tab is hidden; it never moves under
 * reduced motion; and a visible pause button sits by the counter (WCAG 2.2.2).
 * While it moves, the caption is not a live region, so a screen reader is not
 * read a new title every second.
 *
 * It is a CSS scroll-snap strip, so it swipes natively, works with the keyboard
 * through the buttons, and costs no animation library. The position is read
 * from the scroll offset, never held as the source of truth.
 *
 * Every control sits in one place, under the photograph: a segmented indicator
 * along its bottom edge, then the caption and its link, then previous, the
 * count and next. They used to be split three ways — arrows on the image,
 * caption below it and dots below that — so finding "the next one" meant
 * looking in two places.
 */
/** How long each piece is shown before the next, in ms. */
const DWELL = 4500;

export function HeroCarousel({ slides, label }: { slides: HeroSlide[]; label: string }) {
  const track = useRef<HTMLUListElement>(null);
  const frame = useRef(0);
  /** The stage (sheet + photograph), the photograph's frame, and the sheet under it. */
  const stage = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  /** Each slide's photograph layer, moved directly — never through state. */
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  /*
    The position and the way it last moved. `dir` drives the caption and the
    counter: going forward the new caption arrives from the right and the
    digit rolls up, going back the reverse — the text moves the way the cloth
    just did instead of switching while the photograph glides. It is null on
    first render, so nothing animates on load.
  */
  type View = { index: number; dir: 'next' | 'prev' | null };
  const [view, setView] = useState<View>({ index: 0, dir: null });
  const index = view.index;

  const goTo = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el) return;
      const next = Math.max(0, Math.min(slides.length - 1, i));
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
    },
    [slides.length],
  );

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    /*
      The cloth moves at its own pace. As a slide travels across the frame its
      photograph drifts a little against the movement and settles from a
      slight zoom to rest, so a change of slide reads as one cloth being drawn
      across another rather than a flat strip sliding. Written straight to the
      layers' style: scrolling never re-renders. Each layer is 12% wider than
      its slide, which is exactly the room the drift needs.
    */
    const paint = () => {
      const w = Math.max(1, el.clientWidth);
      layers.current.forEach((layer, i) => {
        if (!layer) return;
        if (still.matches) {
          layer.style.transform = '';
          return;
        }
        const offset = Math.max(-1, Math.min(1, (el.scrollLeft - i * w) / w));
        layer.style.transform = `translate3d(${(offset * w * 0.06).toFixed(1)}px,0,0) scale(${(
          1 +
          0.045 * Math.abs(offset)
        ).toFixed(4)})`;
      });
    };

    const onScroll = () => {
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        paint();
        const n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
        setView((v) => (n === v.index ? v : { index: n, dir: n > v.index ? 'next' : 'prev' }));
      });
    };
    paint();
    el.addEventListener('scroll', onScroll, { passive: true });
    still.addEventListener('change', paint);
    return () => {
      el.removeEventListener('scroll', onScroll);
      still.removeEventListener('change', paint);
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, []);

  /*
    Depth under the pointer: the photograph leans a few degrees towards a
    mouse and the sheet beneath it shifts the other way, as a cloth held up
    to the light would. Only for a fine pointer without reduced motion; GSAP
    is requested then and not before (the same rule as the smooth-scroll
    provider), so a phone never downloads it for this. Nothing here carries
    information — the carousel is whole without it.
  */
  useEffect(() => {
    const box = stage.current;
    const face = plane.current;
    const under = sheet.current;
    if (!box || !face || !under) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!fine.matches || still.matches) return;

    let cancelled = false;
    let detach: (() => void) | undefined;

    import('gsap').then(({ gsap }) => {
      if (cancelled) return;
      gsap.set(face, { transformPerspective: 1400, transformOrigin: '50% 50%' });
      const ease = { duration: 0.9, ease: 'power3.out' };
      const rotY = gsap.quickTo(face, 'rotationY', ease);
      const rotX = gsap.quickTo(face, 'rotationX', ease);
      const sheetX = gsap.quickTo(under, 'x', ease);
      const sheetY = gsap.quickTo(under, 'y', ease);

      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || still.matches) return;
        const r = box.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        rotY(nx * 4);
        rotX(-ny * 3);
        sheetX(-nx * 12);
        sheetY(-ny * 10);
      };
      const rest = () => {
        rotY(0);
        rotX(0);
        sheetX(0);
        sheetY(0);
      };
      box.addEventListener('pointermove', move);
      box.addEventListener('pointerleave', rest);
      detach = () => {
        box.removeEventListener('pointermove', move);
        box.removeEventListener('pointerleave', rest);
        gsap.killTweensOf([face, under]);
        gsap.set([face, under], { clearProps: 'transform' });
      };
    });

    return () => {
      cancelled = true;
      detach?.();
    };
  }, []);

  const current = slides[Math.min(index, slides.length - 1)];
  const many = slides.length > 1;

  // ---- Moving by itself ------------------------------------------------------
  const root = useRef<HTMLElement>(null);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [playing, setPlaying] = useState(true);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  const running = many && playing && !focused && visible && tabShown && !reduced;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    const onVis = () => setTabShown(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  /*
    Timed from the last advance, not from when the index changed: the index
    only changes partway through the glide, so timing from it would make every
    piece stay the full dwell plus the glide. The filling segment is given what is left.
  */
  const since = useRef(0);
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (running) since.current = performance.now();
  }, [running]);
  useEffect(() => {
    if (!running) return;
    const wait = Math.max(150, DWELL - (performance.now() - since.current));
    if (bar.current) bar.current.style.animationDuration = `${wait}ms`;
    const t = window.setTimeout(() => {
      since.current = performance.now();
      goTo((index + 1) % slides.length);
    }, wait);
    return () => window.clearTimeout(t);
  }, [running, index, slides.length, goTo]);

  /** The visitor moved it: it is theirs now, and stays where they put it. */
  const take = () => setPlaying(false);

  const arrow =
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-border bg-background text-foreground transition-colors hover:border-foreground/40 hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40';

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label={label}
      className="min-w-0"
      onFocus={(e) => {
        // Only a keyboard's focus holds it; a click is handled as taking it.
        if ((e.target as HTMLElement).matches(':focus-visible')) setFocused(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false);
      }}
    >
      {/* The stage: a second sheet of cloth lies under the photograph, offset
          down and to the right, so the frame reads as cloth with depth rather
          than a flat picture. Its offset is set with insets, never a
          transform: GSAP owns the sheet's `transform` for the pointer depth.
          8px on a phone sits inside the container's own gutter. */}
      <div ref={stage} className="relative">
        <div
          ref={sheet}
          aria-hidden="true"
          className="hero-sheet absolute -bottom-2 -right-2 left-2 top-2 rounded-xl border border-border sm:-bottom-3.5 sm:-right-3.5 sm:left-3.5 sm:top-3.5"
        />
      <div
        ref={plane}
        className="relative overflow-hidden rounded-xl border border-border bg-cotton-300 shadow-[0_30px_60px_-40px_rgb(0_0_0/0.55)]"
      >
        {/* A scrolling strip with no links in it: focusable, so a keyboard
            can scroll it with the arrow keys (WCAG 2.1.1; axe
            `scrollable-region-focusable`), and named for that stop. */}
        <ul
          ref={track}
          tabIndex={0}
          onPointerDown={take}
          onTouchStart={take}
          onWheel={(e) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) take();
          }}
          aria-label="Photographs — use the arrow keys to scroll"
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) => (
            <li
              key={slide.id}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}: ${slide.title}`}
              // Square from `lg`: 5:6 made the photograph taller than a 900px
              // laptop screen and left the text column floating beside it.
              className="relative aspect-square w-full shrink-0 snap-center overflow-hidden sm:aspect-[5/4] lg:aspect-auto lg:h-[clamp(17rem,calc(100svh-22rem),44rem)]"
            >
              <div
                ref={(node) => {
                  layers.current[i] = node;
                }}
                className="absolute inset-y-0 -left-[6%] -right-[6%]"
              >
                <Image
                  src={slide.image}
                  alt={slide.alt}
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 56vw, 112vw" quality={90}
                  className="object-cover"
                />
              </div>
              {/*
                The colour develops: a veil of the page ground over the first
                frame lifts over a second, the way kasim darkens on the cloth
                as you watch. The photograph underneath is painted from the
                first frame (the veil is its own layer and never hides it), so
                LCP is not held back. `opacity: 0` at rest — under reduced
                motion there is no veil at all.
              */}
              {i === 0 && (
                <span aria-hidden="true" className="colour-develop absolute inset-0" />
              )}
            </li>
          ))}
        </ul>

        {/*
          The indicator, along the photograph's bottom edge.

          Each segment is a 44px-tall button (the visible bar is 3px of it), so
          the row is a proper touch target without covering the picture; the
          bars sit on a soft scrim so they read on a pale cloth as well as a
          dark one. Hidden when there is only one frame.
        */}
        {many && (
          <ul
            className="absolute inset-x-0 bottom-0 flex bg-gradient-to-t from-kasim-950/45 to-transparent px-2"
            aria-label="Choose a slide"
          >
            {slides.map((slide, i) => (
              <li key={slide.id} className="flex-1">
                <button
                  type="button"
                  onClick={() => {
                    take();
                    goTo(i);
                  }}
                  aria-label={`Show ${slide.title}`}
                  aria-current={i === index ? 'true' : undefined}
                  className="group flex h-11 w-full items-end px-1 pb-3 focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      'h-[3px] w-full rounded-full transition-colors duration-300 motion-reduce:transition-none',
                      'group-focus-visible:ring-2 group-focus-visible:ring-cotton-50 group-focus-visible:ring-offset-1 group-focus-visible:ring-offset-transparent',
                      'relative overflow-hidden',
                      i === index && !running ? 'bg-cotton-50' : 'bg-cotton-50/40 group-hover:bg-cotton-50/70',
                    )}
                  >
                    {/* The time left on this piece, filling while it moves. */}
                    {i === index && running && (
                      <span
                        key={index}
                        ref={bar}
                        className="shelf-dwell absolute inset-y-0 left-0 rounded-full bg-cotton-50"
                        style={{ animationDuration: `${DWELL}ms` }}
                      />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3 sm:mt-7 lg:mt-5">
        {/* The caption is announced when it changes, once, as a whole. */}
        <div className="min-w-[12rem] flex-1" aria-live={running ? 'off' : 'polite'} aria-atomic="true">
          {/* Keyed inside the live region, never on it: the region itself
              must persist for the change to be announced, once, whole. */}
          <div key={index} className={cn('min-w-0', view.dir && `caption-from-${view.dir}`)}>
            {/* The caption is the link: name and price lead to the piece. */}
            <Link
              href={current.href}
              className="group/cta block min-h-[2.75rem] rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
            >
              {/* Two lines, reserved on a phone so the caption's height does not
                  jump between slides; never cut mid-word with an ellipsis. */}
              <span className="line-clamp-2 min-h-[2.75em] font-display text-lg leading-snug underline-offset-4 [text-wrap:balance] group-hover/cta:underline sm:min-h-0">
                {current.title}
                <ArrowRight
                  className="ml-1.5 inline h-4 w-4 align-[-0.125em] text-primary transition-transform duration-200 motion-safe:group-hover/cta:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{current.detail}</span>
            </Link>
          </div>
        </div>

        {many && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                take();
                goTo(index - 1);
              }}
              disabled={index === 0}
              className={arrow}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Previous</span>
            </button>
            <p className="tabular min-w-[3.25rem] text-center text-sm text-muted-foreground">
              <span
                key={index}
                className={cn(
                  'inline-block font-medium text-foreground',
                  view.dir && `count-from-${view.dir}`,
                )}
              >
                {index + 1}
              </span>
              <span aria-hidden="true"> / </span>
              <span className="sr-only"> of </span>
              {slides.length}
            </p>
            <button
              type="button"
              onClick={() => {
                take();
                goTo(index + 1);
              }}
              disabled={index === slides.length - 1}
              className={arrow}
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Next</span>
            </button>
            {!reduced && (
              <button type="button" onClick={() => setPlaying((v) => !v)} className={arrow}>
                {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                <span className="sr-only">{playing ? 'Stop moving through the pieces' : 'Move through the pieces'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
