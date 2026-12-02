'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ShelfTab = {
  id: string;
  label: string;
  blurb: string;
  /** Shown only where the view narrows the shelf; null when it is the whole shelf. */
  count: number | null;
  link: { label: string; href: string };
};

/** The last view a visitor chose, remembered in their own browser only. */
const STORAGE_KEY = 'svl_shelf_view';

/**
 * The shelf: heading and the ways out on one line, the views as swing tags
 * under it, then the chosen view's pieces across the full width.
 *
 * The tags are the shop's own `.tag-chip`, so the home page and `/shop` read
 * as one design. Only the selection lives here: the panels are rendered on the
 * server and handed in, and unselected ones are `hidden`, so their lazy
 * photographs are not fetched until somebody opens them.
 *
 * A real tablist: one tab stop, arrows move and select, Home and End jump to
 * the ends. The chosen view is remembered in `localStorage` (a per-visitor
 * convenience; without storage the first view opens, as on a first visit).
 * It is restored after mount, so the server and the first client render agree.
 */
export function ShelfTabs({
  tabs,
  panels,
  header,
  footer,
}: {
  tabs: ShelfTab[];
  panels: React.ReactNode[];
  header: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const [selected, setSelected] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);

  // The pinned head's height, for the large frame that pins under it.
  useEffect(() => {
    const el = head.current;
    const box = root.current;
    if (!el || !box) return;
    const sync = () => box.style.setProperty('--shelf-head', `${el.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const current = tabs[selected] ?? tabs[0];

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const i = tabs.findIndex((t) => t.id === saved);
      if (i > 0) setSelected(i);
    } catch {
      // Storage blocked: the first view, as on a first visit.
    }
    // Restored once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (i: number, focus = false) => {
    const next = (i + tabs.length) % tabs.length;
    setSelected(next);
    if (focus) buttons.current[next]?.focus();
    try {
      window.localStorage.setItem(STORAGE_KEY, tabs[next].id);
    } catch {
      // Not remembered; nothing else depends on it.
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => choose(selected + 1, true),
      ArrowDown: () => choose(selected + 1, true),
      ArrowLeft: () => choose(selected - 1, true),
      ArrowUp: () => choose(selected - 1, true),
      Home: () => choose(0, true),
      End: () => choose(tabs.length - 1, true),
    };
    const action = keys[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };

  return (
    <div ref={root}>
      {/* The head stays pinned under the site header while the pieces scroll,
          and leaves with the section. Only where the window is big enough for
          the pieces to keep a useful share of it. */}
      <div
        ref={head}
        className="bg-background pb-2 [@media(min-width:1024px)_and_(min-height:720px)]:sticky [@media(min-width:1024px)_and_(min-height:720px)]:top-0 [@media(min-width:1024px)_and_(min-height:720px)]:pt-3 [@media(min-width:1024px)_and_(min-height:720px)]:z-20 [@media(min-width:1024px)_and_(min-height:720px)]:[&_.eyebrow]:hidden [@media(min-width:1024px)_and_(min-height:720px)]:[&_h2]:mt-0 [@media(min-width:1024px)_and_(min-height:720px)]:[&_h2]:text-[2rem]"
      >
      {/* ---- Heading, and the ways out of the section ---------------------- */}
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between md:gap-10">
        <div className="min-w-0 max-w-2xl">{header}</div>
        {footer && <div className="shrink-0">{footer}</div>}
      </div>

      {/* ---- The views, as swing tags -------------------------------------- */}
      <div className="mt-3 flex flex-col gap-y-2 border-b border-border pb-2 lg:flex-row lg:items-center lg:justify-between lg:gap-x-6">
      <div
        role="tablist"
        aria-label="Ways to browse the shelf"
        onKeyDown={onKeyDown}
        className="snap-rail -mx-5 min-w-0 gap-2 px-5 pb-1 md:mx-0 md:flex-wrap md:px-0"
      >
        {tabs.map((tab, i) => {
          const active = i === selected;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`shelf-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`shelf-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => choose(i)}
              // The tag is clipped to its shape, so the button carries the ring.
              // `relative` holds the sr-only count inside the button: without it
              // the note was placed off the end of the scrolling row and widened
              // the page by 294px on a phone.
              className="relative inline-flex shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="tag-chip" data-active={active ? 'true' : undefined}>
                {tab.label}
                {tab.count != null && (
                  <span className={cn('tabular ml-2 text-xs', active ? 'opacity-90' : 'font-semibold')}>
                    {tab.count}
                    <span className="sr-only"> {tab.count === 1 ? 'piece' : 'pieces'}</span>
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

        <Link
          key={`link-${current.id}`}
          href={current.link.href}
          className="group/link inline-flex min-h-[2.75rem] shrink-0 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {current.link.label}
          <ArrowRight
            className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>
      {/* What the chosen view is. */}
      <p key={current.id} className="brief-line mt-2 text-sm leading-relaxed text-muted-foreground">
        {current.blurb}
      </p>
      </div>

      {/* ---- The chosen view's pieces ------------------------------------- */}
      <div className="mt-4">
        {tabs.map((tab, i) => (
          <div
            key={tab.id}
            role="tabpanel"
            id={`shelf-panel-${tab.id}`}
            aria-labelledby={`shelf-tab-${tab.id}`}
            hidden={i !== selected}
            className="motion-safe:duration-300 motion-safe:animate-in motion-safe:fade-in"
          >
            {panels[i]}
          </div>
        ))}
      </div>
    </div>
  );
}
