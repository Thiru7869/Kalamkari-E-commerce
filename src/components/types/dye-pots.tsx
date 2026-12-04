'use client';

import { useState } from 'react';
import { CycleControl } from '@/components/home/cycle-control';
import { useAutoCycle } from '@/components/home/use-auto-cycle';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { RevealMark } from '@/components/motion/reveal-on-scroll';

export type PotStory = {
  slug: string;
  name: string;
  localName?: string;
  hex: string;
  /** 'light' = pale text on this ground. 'dark' = ink text on this ground. */
  ink: 'light' | 'dark';
  source: string;
  method: string;
  body: string;
  note: string;
  usedFor?: string;
  routes?: { label: string; body: string }[];
  count: number;
};

/** The two inks, from the palette: cotton-50 and kasim-950. */
const INK = { light: '#FDFBF6', dark: '#141312' } as const;

/**
 * The pots, one at a time.
 *
 * Choosing a colour does two things and both stay inside this section: it
 * floods the section's own background with that dye, and it opens an account of
 * how that colour is made in the same panel. Nothing outside the section
 * changes, and nothing navigates.
 *
 * Every ground is paired with the ink that clears AA against it — the pairing
 * is the one `colourStories` already carries and `audit:ink` checks — and all
 * text in the flooded state is set in that ink at full strength, never as a
 * tint of it, so contrast is the pair's contrast and not something the
 * background happens to leave over.
 *
 * The first colour is chosen on arrival and, left alone, the section steps
 * through the rest, starting again from the first when the mouse leaves
 * (`useAutoCycle`; the owner's choice, 2026-12-02). Only a choice the visitor
 * makes is announced. The background change is a colour transition only and is
 * dropped under reduced motion.
 */
export function DyePots({
  pots,
  category,
  eyebrow,
  title,
  lead,
  id = 'colours',
  headingId = 'colours-heading',
  className = 'border-y border-border',
  action,
}: {
  pots: PotStory[];
  /** The shop listing the colour links filter; without one, the whole shop. */
  category?: string;
  eyebrow: string;
  title: string;
  lead: string;
  id?: string;
  headingId?: string;
  /** The section's ground and rules at rest (before a colour is chosen). */
  className?: string;
  /** A link beside the heading, in the section's current ink. */
  action?: { label: string; href: string };
}) {
  const { ref, bind, active, setActive, running, paused, toggle, stop, moves } = useAutoCycle<HTMLElement>(
    pots.length,
  );
  const [announced, setAnnounced] = useState('');
  /** Which of a colour's routes is being read. Only green has more than one. */
  const [route, setRoute] = useState(0);
  const pot = pots[active] ?? pots[0];
  const ink = INK[pot.ink];

  const choose = (i: number) => {
    const p = pots[i];
    setActive(i);
    setAnnounced(`${p.name}: ${p.method}. ${p.count > 0 ? `${p.count} in the store.` : 'None in the store now.'}`);
  };

  return (
    <section
      ref={ref}
      {...bind}
      id={id}
      aria-labelledby={headingId}
      className={`scroll-mt-20 py-8 transition-colors duration-500 motion-reduce:transition-none ${className}`}
      style={{ backgroundColor: pot.hex, color: ink }}
    >
      <div className="container">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="max-w-5xl">
            <p className="eyebrow" style={{ color: ink }}>
              {eyebrow}
            </p>
            <h2 id={headingId} className="mt-2 text-display-sm">
              {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed">
              {lead}
            </p>
          </div>
          {action && (
            <Link
              href={action.href}
              className="group/link inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {action.label}
              <ArrowRight
                className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          )}
          {moves && (
            <CycleControl active={active} running={running} paused={paused} onToggle={toggle} label="colours" />
          )}
        </div>

        <RevealMark>
        <div
          role="group"
          aria-label="Colours"
          className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {pots.map((p, i) => {
            const on = i === active;
            return (
              <div key={p.slug} className="reveal-item grid" style={{ '--i': i } as React.CSSProperties}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => choose(i)}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setActive(i);
                }}
                // A tap keeps the colour the visitor picked.
                onPointerUp={(e) => {
                  if (e.pointerType !== 'mouse') stop();
                }}
                className="flex min-h-[3rem] items-center gap-3 rounded-sm border px-2 py-1 text-left transition duration-swift ease-swift hover:bg-foreground/[0.04] motion-safe:hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                style={{ borderColor: on ? ink : `${ink}55`, borderWidth: on ? 2 : 1 }}
              >
                {/* The chosen pot's swatch settles a little larger, as if
                    lifted from the row. */}
                <span
                  aria-hidden="true"
                  className={`h-7 w-7 shrink-0 rounded-[2px] ring-1 ring-inset ring-foreground/25 transition-transform duration-300 ease-kalam motion-reduce:transition-none ${on ? 'scale-110' : ''}`}
                  style={{ backgroundColor: p.hex, boxShadow: `0 0 0 1px ${ink}99` }}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium leading-tight">{p.name}</span>
                  <span className="tabular block text-xs opacity-90">
                    {p.count > 0 ? `${p.count} in the store` : 'None in the store now'}
                  </span>
                </span>
              </button>
              </div>
            );
          })}
        </div>
        </RevealMark>

        {/* Only the visitor's own choice is announced, never a step the section
            takes by itself, and never a whole account (see CLAUDE.md). */}
        <p className="sr-only" aria-live="polite">
          {announced}
        </p>

        <div className="mt-5 grid text-sm">
          {pots.map((pot, i) => {
            const on = i === active;
            return (
            <div
              // Re-keyed as it takes over, so `brief-line` plays again.
              key={on ? `${pot.slug}-on` : pot.slug}
              className={`grid content-start gap-4 [grid-area:1/1] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-12 ${on ? 'brief-line' : 'invisible'}`}
            >
              <div className="max-w-[36rem]">
                <h3 className="font-display text-2xl leading-tight">
                  {pot.name}
                  {pot.localName && (
                    <span className="ml-3 text-base font-normal">({pot.localName})</span>
                  )}
                </h3>
                <p className="mt-1 text-xs font-medium uppercase tracking-[0.1em]">{pot.method}</p>
                <p className="mt-2 leading-relaxed">{pot.body}</p>
                <p className="mt-2 border-l-2 pl-4 leading-relaxed" style={{ borderColor: INK[pot.ink] }}>
                  {pot.note}
                </p>
                {/* A colour with several routes gives the second column to them. */}
                {pot.routes && pot.usedFor && <p className="mt-2 leading-relaxed">{pot.usedFor}</p>}
              </div>

              <div className="flex flex-col gap-3">
                <dl className="flex flex-col gap-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-[0.12em]">Made from</dt>
                    <dd className="mt-1 leading-relaxed">{pot.source}</dd>
                  </div>
                  {pot.routes && (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-[0.12em]">The four routes</dt>
                      <dd>
                        <div role="group" aria-label={`Routes to ${pot.name}`} className="mt-1.5 flex flex-wrap gap-1.5">
                          {pot.routes.map((r, k) => (
                            <button
                              key={r.label}
                              type="button"
                              aria-pressed={k === route}
                              onClick={() => setRoute(k)}
                              onPointerEnter={(e) => {
                                if (e.pointerType === 'mouse') setRoute(k);
                              }}
                              className="min-h-9 rounded-sm border px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11"
                              style={{ borderColor: k === route ? INK[pot.ink] : `${INK[pot.ink]}55`, borderWidth: k === route ? 2 : 1 }}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                        {/* Stacked, so reading another route never moves the page. */}
                        <div className="mt-2 grid">
                          {pot.routes.map((r, k) => (
                            <p key={r.label} className={`leading-relaxed [grid-area:1/1] ${k === route ? '' : 'invisible'}`}>
                              {r.body}
                            </p>
                          ))}
                        </div>
                      </dd>
                    </div>
                  )}
                  {pot.usedFor && !pot.routes && (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-[0.12em]">
                        Where it lands on a piece
                      </dt>
                      <dd className="mt-1 leading-relaxed">{pot.usedFor}</dd>
                    </div>
                  )}
                </dl>
                {pot.count === 0 ? (
                  <p className="leading-relaxed">
                    Nothing in this colour is in the store just now.
                  </p>
                ) : (
                  <Link
                    href={`${category ? `/shop/${category}` : '/shop'}?dye=${pot.slug}`}
                    className="inline-flex min-h-[2.75rem] items-center gap-1.5 font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    See the {pot.count} in this colour
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </div>

            </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
