'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn, formatPrice } from '@/lib/utils';

/** A piece on sale credited to the person (`Product.artisan`). */
export type FamilyPiece = { slug: string; name: string; price: number; image: string };

/** The fields a profile shows — every one of them read from `src/content/family.ts`. */
export type FamilyProfile = {
  id: string;
  name: string;
  /** Has died: the open panel writes "Late" before the name. */
  late: boolean;
  /** The initial before the given name ("M"). */
  initial: string;
  givenName: string;
  /** "First generation" for the founders, "Second generation" for their children. */
  generation: string;
  role: string;
  /** `short`: the one line under the role. */
  summary: string;
  /** The `more` paragraph about their own work (`workshopNote`). */
  workshop?: string;
  /** The first paragraph of `body`. */
  biography: string;
  /** Only where `family.ts` records one, on the record. */
  quote?: { text: string; attribution: string };
  /** A real photograph of the person, or null until the store supplies one. */
  photo: { src: string; position: string } | null;
  /** Tailwind classes from the person's dye accent (`ACCENTS` in family.ts). */
  accent: { bg: string; text: string; wash: string };
  /** Their own page, /our-story/<id>. */
  href: string;
  /** Up to three pieces on sale credited to them, and how many there are. */
  pieces: FamilyPiece[];
  pieceTotal: number;
};

/** How long a mouse rests on a panel before it opens: passing across does nothing. */
const HOVER_OPEN = 120;

/**
 * The family: five panels side by side, one per person, the open one wide.
 *
 * A mouse resting on a panel opens it, the others narrowing to a strip with the
 * person's name; leaving keeps the last one open, so the section is
 * never empty. A tap or keyboard focus opens one as well. Nothing moves on its
 * own (the hero is the one thing on the home page that does), so there is no
 * pause button here.
 *
 * Each panel shows the person's photograph where the store has one
 * (`familyPhoto`), otherwise a flat ground of their dye (a zoomed, darkened
 * swatch read as a photograph that had failed to load). The open panel names them, their
 * generation and role, their one line, up to three pieces on sale credited to
 * them, and links to their page. Every field is mapped from `family.ts` in
 * `page.tsx`; the component holds no copy.
 *
 * From `lg` the panels share a row and the open one takes six and a half parts
 * of the width to the others' one; below it they stack, the open one tall.
 * The panels glide over 700ms and the open panel's text fades up as it widens;
 * the one before closes at the same time. This is the first animation, which the
 * owner chose (2026-12-02) over every later retiming. None of it under reduced
 * motion. Nothing is scaled.
 *
 * A panel with no photograph carries the person's initials, large and faint, so
 * the open one looks designed rather than missing a picture.
 */
export function FamilyProfiles({ members }: { members: FamilyProfile[] }) {
  const [open, setOpen] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const rest = (i: number) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(i), HOVER_OPEN);
  };
  const leave = () => window.clearTimeout(timer.current);

  return (
    <ul
      aria-label="The family"
      onPointerLeave={leave}
      className="flex flex-col gap-2 lg:h-[clamp(30rem,calc(100svh-11rem),42rem)] lg:flex-row lg:gap-3"
    >
      {members.map((m, i) => {
        const on = i === open;
        const panelId = `family-panel-${m.id}`;
        return (
          <li
            key={m.id}
            onPointerEnter={rest(i)}
            className={cn(
              'group/fam relative isolate min-w-0 overflow-hidden rounded-xl bg-kasim-950',
              'transition-[flex-grow,height] duration-700 [transition-timing-function:cubic-bezier(0.22,0.8,0.24,1)] motion-reduce:transition-none',
              // Below `lg`: a stack, the open one tall. From `lg`: a row, the open one wide.
              on ? 'h-[33rem] sm:h-[36rem]' : 'h-[4.5rem]',
              'lg:h-auto lg:basis-0',
              on ? 'lg:grow-[6.5]' : 'lg:grow',
            )}
          >
            {/* The picture: the person's photograph, or their dyed cloth meanwhile.
                Never scaled past the panel: a scaled layer counts as content the
                panel clips, and the veils below already mark open and closed. */}
            <div aria-hidden="true" className="absolute inset-0 -z-10">
              {m.photo ? (
                <Image
                  src={m.photo.src}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className="object-cover"
                  style={{ objectPosition: m.photo.position }}
                />
              ) : (
                <span className={cn('absolute inset-0', m.accent.wash)} />
              )}
              {/* Only in the open panel: in a strip it would be clipped. */}
              {!m.photo && on && (
                <span className="absolute right-5 top-3 select-none font-display text-[6rem] leading-none text-cotton-50/15 motion-safe:animate-in motion-safe:fade-in motion-safe:fill-mode-both motion-safe:delay-300 motion-safe:duration-700 sm:right-8 sm:top-6 sm:text-[9rem] xl:text-[12rem]">
                  {m.givenName
                    .split(' ')
                    .map((word) => word[0])
                    .join('')}
                </span>
              )}
            </div>
            {/* Veils: a closed strip is dimmed; the open one darkens toward its text. */}
            <span
              aria-hidden="true"
              className={cn(
                'absolute inset-0 -z-10 transition-opacity duration-500 motion-reduce:transition-none',
                'bg-gradient-to-t from-kasim-950/95 via-kasim-950/40 via-45% to-transparent',
                on ? 'opacity-100' : 'opacity-0',
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                'absolute inset-0 -z-10 bg-kasim-950/25 transition-opacity duration-500 group-hover/fam:bg-kasim-950/10 motion-reduce:transition-none',
                on ? 'opacity-0' : 'opacity-100',
              )}
            />
            {/* A photograph also darkens toward the foot of its closed strip,
                where the name sits, clear of the face. */}
            {m.photo && !on && (
              <span
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-gradient-to-t from-kasim-950/90 via-kasim-950/55 via-40% to-transparent to-70%"
              />
            )}

            {/* The control: the whole panel. Closed, it opens the panel; open, the
                panel itself goes to the person's page (pointer only — "Read more"
                is the same link for the keyboard, so it is not announced twice). */}
            <button
              type="button"
              aria-expanded={on}
              aria-controls={panelId}
              onClick={() => setOpen(i)}
              onFocus={() => setOpen(i)}
              className={cn(
                'absolute inset-0 z-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cotton-50',
                on && 'pointer-events-none',
              )}
            >
              <span className="sr-only">
                {m.name}, {m.role}
              </span>
            </button>
            {on && (
              <Link href={m.href} tabIndex={-1} aria-hidden="true" className="absolute inset-0 z-[1]" />
            )}

            {/* Closed: number and name, across on a phone and up the strip from `lg`. */}
            <div
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-0 flex items-center gap-4 px-5 text-cotton-50 transition-opacity duration-300 motion-reduce:transition-none',
                'lg:flex-col lg:items-center lg:justify-end lg:gap-5 lg:px-0 lg:py-6',
                on ? 'opacity-0' : 'opacity-100 delay-200',
              )}
            >
              <span className="font-display text-lg leading-none lg:rotate-180 lg:whitespace-nowrap lg:text-xl lg:[writing-mode:vertical-rl]">
                {m.givenName}
              </span>
              <span className={cn('ml-auto h-px w-8 lg:ml-0 lg:h-8 lg:w-px', m.accent.bg)} />
            </div>

            {/* Open: who they are, what they paint, and their page. */}
            <div
              id={panelId}
              className={cn(
                'pointer-events-none absolute inset-x-0 bottom-0 z-10 p-5 text-cotton-50 sm:p-7',
                'lg:right-auto lg:w-[28rem] lg:p-8 xl:w-[36rem] xl:p-10',
                // Not laid out at all while closed: a 28rem block inside a 6rem
                // strip is hidden text, however invisible. Open, it fades up once
                // the panel has mostly widened.
                on
                  ? 'block motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:fill-mode-both motion-safe:delay-300 motion-safe:duration-500'
                  : 'hidden',
              )}
            >
              <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-cotton-100">
                <span aria-hidden="true" className={cn('h-px w-8', m.accent.bg)} />
                {m.generation} · {m.role}
              </p>
              <h3 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">
                {m.late && 'Late '}
                {m.name}
              </h3>
              <p className="mt-3 max-w-md font-display text-lg leading-snug text-cotton-100 sm:text-xl">
                {m.summary}
              </p>

              {m.pieces.length > 0 && (
                <ul aria-label={`Pieces painted by ${m.name}`} className="mt-5 hidden flex-wrap gap-2 sm:flex">
                  {m.pieces.map((p) => (
                    <li key={p.slug} className="min-w-0">
                      <Link
                        href={`/product/${p.slug}`}
                        tabIndex={on ? undefined : -1}
                        className="pointer-events-auto flex max-w-[15rem] items-center gap-2 rounded-full bg-cotton-50/10 py-1 pl-1 pr-3.5 ring-1 ring-cotton-50/20 backdrop-blur-sm transition-colors hover:bg-cotton-50/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50"
                      >
                        <span className="relative block h-8 w-8 shrink-0 overflow-hidden rounded-full bg-kasim-900">
                          <Image src={p.image} alt="" fill sizes="(min-width: 1800px) 64px, 32px" className="object-cover" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium">{p.name}</span>
                          <span className="tabular block text-[0.6875rem] text-cotton-100">{formatPrice(p.price)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-6">
              <Link
                href={m.href}
                tabIndex={on ? undefined : -1}
                className="group/link pointer-events-auto inline-flex min-h-[2.75rem] items-center gap-2 rounded-btn bg-cotton-50 px-5 text-sm font-semibold text-kasim-950 transition-colors hover:bg-cotton-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50 focus-visible:ring-offset-2 focus-visible:ring-offset-kasim-950"
              >
                Read more
                <span className="sr-only"> about {m.name}</span>
                <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5" aria-hidden="true" />
              </Link>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
