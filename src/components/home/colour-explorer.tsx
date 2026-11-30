'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn, formatPrice } from '@/lib/utils';

export type ExplorerPiece = { slug: string; name: string; price: number; image: string };

export type ExplorerColour = {
  slug: string;
  name: string;
  hex: string;
  ink: 'light' | 'dark';
  localName?: string;
  method?: string;
  source: string;
  /** The family's single fact about the pot — a whole sentence, never cut. */
  note?: string;
  /** Where the full story of the pot is told. */
  storyHref: string;
  count: number;
  /** Lowest and highest price on sale in this dye, in paise. */
  minPrice: number | null;
  maxPrice: number | null;
  pieces: ExplorerPiece[];
};

/** Slots beside the story; an empty one becomes a "how it is made" tile. */
const SLOTS = 3;

/**
 * The colour explorer: one dye at a time — its story on a ground of its own
 * colour, three pieces painted with it beside, and a link to all of them.
 *
 * The panel is dip-dyed: solid dye under the story, bleeding into a pale tint
 * of the same dye under the pieces, like cloth dipped halfway into the pot
 * (`.dye-dip`). A new colour soaks in from the pot that was chosen
 * (`.dye-soak`, a clip-path grown from that point) over the old one; under
 * reduced motion it simply changes. The pieces' text sits on the pale side, so
 * its contrast does not depend on the dye.
 *
 * It does not move on its own: the hero is the one thing on the home page
 * that does, so the page has one pause button, not four. The colours are a
 * real tablist, so a screen-reader user picks one and hears its panel.
 */
export function ColourExplorer({ colours }: { colours: ExplorerColour[] }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const pick = (i: number, focus = false) => {
    const next = (i + colours.length) % colours.length;
    setActive(next);
    if (focus) tabs.current[next]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => pick(active + 1, true),
      ArrowLeft: () => pick(active - 1, true),
      Home: () => pick(0, true),
      End: () => pick(colours.length - 1, true),
    };
    const action = keys[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };

  const c = colours[active];
  const light = c.ink === 'light';

  /*
    The soak: the old colour stays on the base layer until the new one, keyed
    on top, has spread from the chosen pot across the panel. Its origin is the
    pot's centre, measured against the panel and written straight to the
    layer before paint.
  */
  const [settled, setSettled] = useState(c.hex);
  const panel = useRef<HTMLDivElement>(null);
  const soak = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = panel.current?.getBoundingClientRect();
    const pot = tabs.current[active]?.getBoundingClientRect();
    if (!box || !pot || !soak.current) return;
    const x = ((pot.left + pot.width / 2 - box.left) / Math.max(1, box.width)) * 100;
    soak.current.style.setProperty('--soak-x', `${Math.max(0, Math.min(100, x)).toFixed(1)}%`);
  }, [active]);

  const empty = Math.max(0, SLOTS - c.pieces.length);

  return (
    <div>
      {/* ---- The pots: choose a colour ------------------------------------ */}
      {/* From `lg` the pots sit together in one tray, centred over the panel. */}
      <div className="flex items-center gap-3 lg:mx-auto lg:w-fit lg:max-w-full lg:rounded-2xl lg:border lg:border-border lg:bg-background lg:py-1.5 lg:pl-3 lg:pr-2 lg:shadow-[0_10px_30px_-22px_rgb(0_0_0/0.5)]">
        <div
          role="tablist"
          aria-label="Colours"
          onKeyDown={onKeyDown}
          className="snap-rail -mx-5 min-w-0 flex-1 gap-1 px-5 md:mx-0 md:px-0 lg:flex-none lg:gap-0"
        >
          {colours.map((colour, i) => {
            const on = i === active;
            return (
              <button
                key={colour.slug}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`colour-tab-${colour.slug}`}
                aria-selected={on}
                aria-controls="colour-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => pick(i)}
                className="group relative flex w-[4.75rem] shrink-0 flex-col items-center rounded-2xl px-1 py-1.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-cotton-100 dark:focus-visible:ring-offset-card sm:w-[5.5rem] lg:w-[6.75rem] xl:w-[7.5rem]"
              >
                <span className="relative grid h-14 w-14 place-items-center">
                  {/* The chosen pot's ring. */}
                  {on && (
                    <span aria-hidden="true" className="absolute inset-0 rounded-full ring-2 ring-primary" />
                  )}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'dye-pot block rounded-full ring-1 ring-foreground/15 transition-all duration-300 dark:ring-foreground/40',
                      on ? 'h-11 w-11' : 'h-10 w-10 motion-safe:group-hover:-translate-y-0.5',
                    )}
                    style={{ backgroundColor: colour.hex }}
                  />
                </span>
                <span
                  className={cn(
                    'mt-1.5 text-xs leading-tight transition-colors',
                    on ? 'font-semibold text-foreground' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                >
                  {colour.name}
                </span>
                <span className="tabular mt-0.5 text-[0.6875rem] leading-none text-muted-foreground">
                  {colour.count}
                  <span className="sr-only"> {colour.count === 1 ? 'piece' : 'pieces'} on sale</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ---- The chosen colour: its story, and pieces painted with it ------ */}
      <div
        ref={panel}
        id="colour-panel"
        role="tabpanel"
        aria-labelledby={`colour-tab-${c.slug}`}
        className="relative isolate mt-3 overflow-hidden rounded-[1.75rem] ring-1 ring-foreground/10 sm:mt-5 lg:mt-6"
      >
        {/* The colour already in the cloth, and the new one soaking in over it. */}
        <div aria-hidden="true" className="dye-dip absolute inset-0 -z-10" style={{ ['--dip' as string]: settled }} />
        <div
          ref={soak}
          key={c.slug}
          aria-hidden="true"
          className={cn('dye-dip absolute inset-0 -z-10', settled !== c.hex && 'dye-soak')}
          style={{ ['--dip' as string]: c.hex }}
          onAnimationEnd={() => setSettled(c.hex)}
        />

        <div className="grid grid-cols-1 lg:min-h-[clamp(17rem,calc(100svh-29rem),27rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* The story, on the solid dye. Below `lg` it carries the dye itself. */}
          <div
            key={`story-${c.slug}`}
            className={cn(
              'flex min-h-0 flex-col justify-between p-5 motion-safe:animate-in motion-safe:fade-in sm:p-8 lg:!bg-transparent lg:py-8 lg:pl-8 lg:pr-14 xl:pl-10',
              light ? 'text-cotton-50' : 'text-kasim-900',
            )}
            style={{ backgroundColor: c.hex }}
          >
            <div className="min-h-0">
              {(c.localName || c.method) && (
                <p className="font-inscription text-xs uppercase tracking-[0.16em]">
                  {[c.localName, c.method].filter(Boolean).join(' · ')}
                </p>
              )}
              <h3 className="mt-1.5 font-display text-2xl leading-tight sm:mt-2 sm:text-4xl">{c.name}</h3>
              {c.note && (
                <p className="mt-3 font-display text-lg leading-snug sm:text-xl [@media(max-height:760px)]:text-base">
                  {c.note}
                </p>
              )}
              <p className="mt-3 text-xs leading-relaxed max-sm:hidden [@media(max-height:760px)]:hidden">
                From {lowerFirst(c.source)}.
              </p>
            </div>
            <div className="mt-5">
              {c.minPrice != null && c.maxPrice != null && (
                <p className="tabular text-sm">
                  {c.minPrice === c.maxPrice
                    ? formatPrice(c.minPrice)
                    : `${formatPrice(c.minPrice)} – ${formatPrice(c.maxPrice)}`}
                </p>
              )}
              <Link
                href={`/shop?dye=${c.slug}#pieces`}
                className={cn(
                  'group/link mt-2 inline-flex min-h-[2.75rem] items-center gap-2 rounded-btn px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
                  light
                    ? 'bg-cotton-50 text-kasim-900 hover:bg-cotton-100 focus-visible:ring-cotton-50'
                    : 'bg-kasim-900 text-cotton-50 hover:bg-kasim-800 focus-visible:ring-kasim-900',
                )}
              >
                {c.count === 1 ? 'See the piece' : `See all ${c.count} pieces`}
                <span className="sr-only"> in {c.name}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>

          {/* The pieces, on the pale side of the dip. */}
          <ul
            key={`pieces-${c.slug}`}
            aria-label={`Pieces in ${c.name}`}
            className="grid min-h-0 grid-cols-3 gap-3 p-3 motion-safe:animate-in motion-safe:fade-in sm:gap-5 sm:p-5 lg:py-6 lg:pl-2 lg:pr-6"
          >
            {c.pieces.map((p) => (
              <li key={p.slug} className="flex min-h-0 flex-col">
                <Link
                  href={`/product/${p.slug}`}
                  className="group flex min-h-0 flex-1 flex-col rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-muted shadow-[0_14px_28px_-20px_rgb(0_0_0/0.6)] sm:aspect-[4/5] lg:aspect-auto lg:min-h-[9rem] lg:flex-1">
                    <Image
                      src={p.image}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 18vw, 31vw"
                      className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className="mt-1.5 line-clamp-1 text-xs font-medium sm:mt-2 sm:text-sm">{p.name}</span>
                  <span className="tabular text-xs text-foreground/80 sm:text-sm">{formatPrice(p.price)}</span>
                </Link>
              </li>
            ))}
            {/* Fewer pieces than slots: the rest is the pot's own story, never a gap. */}
            {empty > 0 && (
              <li className={cn('flex min-h-0', empty === 2 && 'col-span-2', empty === 3 && 'col-span-3')}>
                <Link
                  href={c.storyHref}
                  className={cn(
                    'group/pot relative flex min-h-[6rem] flex-1 flex-col justify-end overflow-hidden rounded-xl p-2.5 ring-1 ring-inset ring-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-5',
                    light ? 'text-cotton-50' : 'text-kasim-900',
                  )}
                  style={{ backgroundColor: c.hex }}
                >
                  <span aria-hidden="true" className="dye-pot-rings absolute -right-10 -top-10 h-40 w-40 rounded-full" />
                  <span className="relative font-inscription text-[0.6875rem] uppercase tracking-[0.16em] max-sm:hidden">The pot</span>
                  <span className="relative mt-1 font-display text-sm leading-tight sm:text-xl sm:leading-snug">How {c.name} is made</span>
                  <ArrowRight
                    aria-hidden="true"
                    className="relative mt-2 h-4 w-4 transition-transform motion-safe:group-hover/pot:translate-x-1"
                  />
                </Link>
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

function lowerFirst(s: string): string {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}
