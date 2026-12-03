'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CycleControl } from '@/components/home/cycle-control';
import { useAutoCycle } from '@/components/home/use-auto-cycle';
import { TrustRow } from '@/components/story/trust-row';
import { cn } from '@/lib/utils';

export type ThreadPage = {
  href: string;
  title: string;
  intro: string;
  /** The dye this stop is inked in. Decoration only: it says nothing about the page. */
  dye: string;
  /** The same dye thinned to a ground: what the section turns while this stop is chosen. */
  tint: string;
};

type Copy = {
  heading: string;
  explore: string;
  all: { label: string; href: string };
};

/** The drawing is laid out on a 1000 × 40 box and stretched to the row. */
const WIDTH = 1000;

function stopAt(i: number, count: number) {
  return ((i + 0.5) * WIDTH) / count;
}

/** One loose line through the middle of every column, bowing up and down in turn. */
function threadPath(count: number) {
  let d = 'M0 20';
  for (let i = 0; i < count; i++) {
    const from = i ? stopAt(i - 1, count) : 0;
    const to = stopAt(i, count);
    const third = (to - from) / 3;
    const bend = i % 2 ? 31 : 9;
    d += ` C${from + third} ${bend} ${to - third} ${bend} ${to} 20`;
  }
  return `${d} C${stopAt(count - 1, count) + 24} 9 ${WIDTH - 24} 9 ${WIDTH} 20`;
}

/*
  The two darkest dyes would vanish on the dark theme's ground, so there each is
  lifted toward white. `--thread` is what everything is painted with.
*/
const THREAD =
  '[--thread:color-mix(in_srgb,var(--dye),black_12%)] dark:[--thread:color-mix(in_srgb,var(--dye),white_45%)]';

/* The light theme uses the dye's own tint; the dark one mixes the dye into its ground. */
const GROUND =
  '[--ground:var(--tint)] dark:[--ground:color-mix(in_srgb,var(--dye)_28%,hsl(var(--background)))]';

/**
 * The heritage pages as stops on one pen line.
 *
 * From `lg`: the page in focus is named large above the row, and the line inks
 * itself up to its dot. A mouse or keyboard focus chooses; a click or tap
 * follows the link. Left alone it steps along the line by itself, and starts
 * from the first again when the mouse leaves (`useAutoCycle`). Below `lg` seven columns cannot hold their names, so the line runs down
 * the side of a plain list instead, each row with its own sentence.
 *
 * The whole section takes the chosen stop's tint. The line is a
 * drawing made for the site, not a traditional motif.
 */
export function HeritageThread({
  pages,
  copy,
  trust,
}: {
  pages: ThreadPage[];
  copy: Copy;
  trust: { text: string; href: string }[];
}) {
  const { ref, bind, active, setActive, running, paused, toggle, moves } = useAutoCycle<HTMLElement>(pages.length);
  const current = pages[active] ?? pages[0];
  if (!current) return null;

  const count = pages.length;
  const path = threadPath(count);
  const inked = ((stopAt(active, count) + 8) / WIDTH) * 100;

  return (
    <section
      ref={ref}
      {...bind}
      id="heritage-line"
      aria-labelledby="heritage-thread-heading"
      className={cn(
        'relative scroll-mt-24 border-t border-border/70 bg-[var(--ground)] transition-colors duration-700 ease-glide motion-reduce:transition-none',
        GROUND,
        THREAD,
      )}
      style={{ '--dye': current.dye, '--tint': current.tint } as React.CSSProperties}
    >
      <div className="container relative py-10 md:py-14">
        <div className="flex items-center justify-between gap-6">
          <h2 id="heritage-thread-heading" className="eyebrow text-foreground">
            {copy.heading}
          </h2>
          <div className="flex items-center gap-4">
            <p aria-hidden="true" className="tabular text-xs font-medium tracking-[0.16em]">
              {active + 1} / {count}
            </p>
            {moves && (
              <CycleControl active={active} running={running} paused={paused} onToggle={toggle} label="story line" />
            )}
          </div>
        </div>

        {/* The chosen page, large. Below `lg` every row carries its own line. */}
        <div className="mt-4 hidden min-h-[6.5rem] grid-cols-[minmax(0,1fr)_minmax(0,21rem)] items-start gap-12 lg:grid">
          <p key={current.href} className="text-display-md font-display motion-safe:animate-rise-in">
            {current.title}
          </p>
          <div key={`${current.href}-about`} className="motion-safe:animate-rise-in">
            <p className="text-sm leading-relaxed">{current.intro}</p>
            <Link
              href={current.href}
              aria-label={`${copy.explore}: ${current.title}`}
              className="group/go mt-1 inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-semibold underline decoration-1 underline-offset-[6px] hover:decoration-2"
            >
              {copy.explore}
              <ArrowRight
                aria-hidden="true"
                className="h-4 w-4 transition-transform motion-safe:group-hover/go:translate-x-0.5"
              />
            </Link>
          </div>
        </div>

        <div className="relative mt-5 lg:mt-7">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 hidden h-10 lg:block">
            <svg viewBox={`0 0 ${WIDTH} 40`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
              <path d={path} fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke" className="stroke-foreground/25" />
            </svg>
            <div
              className="absolute inset-0 transition-[clip-path] duration-500 ease-glide motion-reduce:transition-none"
              style={{ clipPath: `inset(-12px ${100 - inked}% -12px 0)` }}
            >
              <svg viewBox={`0 0 ${WIDTH} 40`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
                <path
                  d={path}
                  fill="none"
                  stroke="var(--thread)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </div>
          </div>

          {/* The upright thread of the one-column (phone) layout. */}
          <span aria-hidden="true" className="absolute bottom-6 left-[0.34375rem] top-6 w-px bg-foreground/25 md:hidden" />

          <ol
            className="relative grid md:grid-flow-col md:grid-cols-2 md:grid-rows-4 md:gap-x-10 lg:grid-flow-row lg:grid-cols-7 lg:grid-rows-1 lg:gap-x-0"
          >
            {pages.map((page, i) => {
              const on = i === active;
              return (
                <li key={page.href} className="min-w-0">
                  <Link
                    href={page.href}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setActive(i);
                    }}
                    onFocus={() => setActive(i)}
                    className={cn(
                      'group/stop flex min-h-[2.75rem] items-start gap-4 rounded-sm py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      'lg:h-full lg:flex-col lg:items-center lg:gap-3 lg:px-2 lg:pb-3 lg:pt-0 lg:text-center',
                      THREAD,
                    )}
                    style={{ '--dye': page.dye } as React.CSSProperties}
                  >
                    <span aria-hidden="true" className="mt-1.5 grid w-3 shrink-0 place-items-center lg:mt-0 lg:h-10">
                      {/* A slow ring round the stop the line has reached by itself. */}
                      {on && running && (
                        <span className="col-start-1 row-start-1 h-3 w-3 rounded-full bg-[var(--thread)] opacity-60 motion-safe:animate-ping" />
                      )}
                      <span
                        className={cn(
                          'relative col-start-1 row-start-1 block h-3 w-3 rounded-full bg-[var(--thread)] ring-4 ring-[var(--ground)] transition-transform duration-swift ease-swift motion-reduce:transition-none',
                          on && 'scale-150 ring-2 lg:scale-[1.8]',
                        )}
                      />
                    </span>
                    <span className="min-w-0">
                      <span
                        className={cn(
                          'block font-display text-lg leading-snug transition-colors lg:mx-auto lg:max-w-[11ch] lg:text-base',
                          on && 'font-semibold',
                        )}
                      >
                        {page.title}
                      </span>
                      <span className="mt-0.5 block text-sm leading-snug lg:hidden">
                        {page.intro}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-1 border-t border-foreground/10 pt-2">
          <TrustRow items={trust} />
          <Link
            href={copy.all.href}
            className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
          >
            {copy.all.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
