'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import type { NavItem } from '@/content/site';
import { cn } from '@/lib/utils';
import { isActiveHref } from '@/lib/nav-visibility';

/**
 * Desktop navigation with a single-level dropdown for Shop.
 *
 * Built on a real <button> with aria-expanded rather than CSS :hover, so it is
 * operable by keyboard and announced correctly. Hover opens it for mouse users;
 * a short close delay stops the menu snapping shut when the pointer crosses the
 * gap between trigger and panel.
 */

/**
 * The rule that draws under a nav item, out from its centre.
 *
 * `scaleX` on a dedicated span rather than an animated `width`, a `border-b`
 * or a background-size trick. Width and border animations lay out on every
 * frame; a transform stays on the compositor, and — because this span is its
 * own element in normal flow and nothing else positions it — `transform` is
 * free for the animation to own outright. That is the rule the quick-tour card
 * broke, and it is worth not breaking again for an ornament.
 *
 * It costs no height at rest: the span is one pixel tall and always present,
 * so nothing in the header row reflows when the pointer arrives.
 *
 * The active item keeps its rule drawn. That is the only thing distinguishing
 * the current page from a hovered one besides colour, and colour alone is not
 * sufficient — it fails for anybody who cannot separate madder from ink.
 */
function NavRule({ shown }: { shown: boolean }) {
  if (!shown) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-2.5 bottom-1.5 h-px bg-primary xl:inset-x-3"
    />
  );
}

/**
 * The kalam: one stroke that glides to whichever item is hovered, focused from
 * the keyboard, or open, and back to the current page when the pointer leaves.
 *
 * One element for the whole row instead of a rule per item, so moving across
 * the nav reads as a single pen travelling rather than six bars switching on
 * and off. It is a 1px-wide span set by `translateX` + `scaleX` from the
 * measured item, so it never lays anything out. When it appears from nothing
 * it fades in where it is instead of sliding in from the left edge. Under
 * reduced motion it simply jumps.
 *
 * The current page keeps its own static `NavRule` underneath, so "you are
 * here" never depends on the stroke being parked there, and never on colour.
 */
type Stroke = { x: number; y: number; w: number; shown: boolean; slide: boolean };

/**
 * Positioned against the header row (its containing block), not the nav list:
 * the list must stay unpositioned so the Shop and Heritage panels span the
 * whole row. `place()` measures against this span's `offsetParent` for that
 * reason, and sets the vertical position as well as the horizontal one.
 */
function GlidingStroke({
  stroke,
  strokeRef,
}: {
  stroke: Stroke;
  strokeRef: React.RefObject<HTMLSpanElement | null>;
}) {
  return (
    <span
      ref={strokeRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 h-px w-px origin-left bg-primary motion-reduce:!transition-none"
      style={{
        transform: `translate(${stroke.x}px, ${stroke.y}px) scaleX(${Math.max(stroke.w, 0)})`,
        opacity: stroke.shown ? 1 : 0,
        transition: stroke.slide
          ? 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease-out'
          : 'opacity 0.2s ease-out',
      }}
    />
  );
}

/** A quiet text link with an arrow: the panel's way out. */
function PanelExit({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group/foot inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
      <ArrowRight
        className="h-4 w-4 transition-transform motion-safe:group-hover/foot:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

/**
 * The panel's outer shell: positioned against the header row (which runs the
 * full width of the window), unrolled in from the top.
 */
function PanelShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mega-enter absolute inset-x-8 top-full z-50 pt-1 xl:inset-x-10 2xl:inset-x-14">
      <div className="relative max-h-[calc(100svh-6rem)] overflow-y-auto rounded-sm border border-border bg-popover shadow-[0_32px_70px_-40px_rgb(0_0_0/0.45)]">
        <span
          aria-hidden="true"
          className="mega-rule pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-primary/60"
        />
        {children}
      </div>
    </div>
  );
}

/**
 * The preview menu, shared by Shop and Heritage.
 *
 * The pages are set as a list of large serif titles. Pointing at one (or
 * tabbing to it) brings it forward — the others step back, a madder rule draws
 * in before it — and the photograph on the right crossfades to that page, with
 * its line, a counter and the way in. The menu reads like the contents page of
 * a catalogue rather than a grid of links.
 *
 * Every title is an ordinary link in tab order; the photograph is a second,
 * pointer-only way to the same page (`tabIndex={-1}`, hidden from assistive
 * tech), so nothing is announced twice. The first page is in focus until
 * another is chosen. Crossfade and scale are `motion-safe`; under reduced
 * motion the photograph simply changes.
 */
function PreviewMenu({
  eyebrow,
  links,
  trailing,
  footer,
}: {
  eyebrow: string;
  links: NavItem[];
  /** A last row in the list's own style, with no preview of its own. */
  trailing?: { label: string; href: string };
  footer?: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const current = links[active] ?? links[0];
  if (!current) return null;

  return (
    <PanelShell>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,36rem)]">
        <div className="flex flex-col px-8 py-8 xl:px-12 xl:py-10">
          <p className="eyebrow mega-group" style={{ '--mega-i': 0 } as React.CSSProperties}>
            {eyebrow}
          </p>

          {/*
            Both menus are a contents page: two columns of ruled rows, each
            with its number, its title and an arrow. The row in focus takes a
            soft ground, its number turns madder and the arrow comes in; the
            photograph on the right follows it. An optional last row (Shop's
            "All of the shop") fills the grid in the same style.
          */}
          <ol className="mt-5 grid grid-cols-2 gap-x-8 border-t border-border/70 xl:gap-x-12">
            {links.map((child, i) => {
              const on = i === active;
              return (
                <li
                  key={child.href}
                  className="mega-group border-b border-border/70"
                  style={{ '--mega-i': 0.6 + i * 0.3 } as React.CSSProperties}
                >
                  <Link
                    href={child.href}
                    onPointerEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    className="group/item relative isolate grid min-h-[3.5rem] grid-cols-[2rem_minmax(0,1fr)_1rem] items-center gap-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring xl:min-h-[3.75rem]"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-y-1 -inset-x-3 -z-10 rounded-sm bg-foreground/[0.04] transition-opacity duration-300',
                        on ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'tabular text-xs font-medium tracking-[0.08em] transition-colors duration-300',
                        on ? 'text-primary' : 'text-muted-foreground',
                      )}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={cn(
                        'min-w-0 font-display text-lg leading-snug transition-colors duration-300 xl:text-xl',
                        on ? 'text-foreground' : 'text-foreground/70',
                      )}
                    >
                      {child.label}
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className={cn(
                        'h-4 w-4 text-primary transition-[opacity,transform] duration-300 ease-out',
                        on ? 'translate-x-0 opacity-100' : 'opacity-0 motion-safe:-translate-x-1.5',
                      )}
                    />
                  </Link>
                </li>
              );
            })}
            {trailing && (
              <li
                className="mega-group border-b border-border/70"
                style={{ '--mega-i': 0.6 + links.length * 0.3 } as React.CSSProperties}
              >
                <Link
                  href={trailing.href}
                  className="group/item relative isolate grid min-h-[3.5rem] grid-cols-[2rem_minmax(0,1fr)_1rem] items-center gap-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring xl:min-h-[3.75rem]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-1 -inset-x-3 -z-10 rounded-sm bg-primary/[0.05] opacity-0 transition-opacity duration-300 group-hover/item:opacity-100"
                  />
                  <span aria-hidden="true" />
                  <span className="min-w-0 font-display text-lg leading-snug text-primary xl:text-xl">
                    {trailing.label}
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 text-primary transition-transform duration-300 ease-out motion-safe:group-hover/item:translate-x-0.5"
                  />
                </Link>
              </li>
            )}
          </ol>

          {footer && (
            <div className="mega-group mt-auto pt-6" style={{ '--mega-i': 3 } as React.CSSProperties}>
              {footer}
            </div>
          )}
        </div>

        {/* The preview: every photograph is stacked and the active one shown,
            so changing page is a crossfade, not a fresh load. */}
        <Link
          href={current.href}
          tabIndex={-1}
          aria-hidden="true"
          className="mega-feature group relative isolate block min-h-[22rem] overflow-hidden border-l border-border bg-kasim-900"
        >
          {links.map((child, i) =>
            child.image ? (
              <Image
                key={child.href}
                src={child.image}
                alt=""
                fill
                sizes="36rem"
                className={cn(
                  'object-cover transition-[opacity,transform] duration-700 ease-out',
                  i === active ? 'opacity-90' : 'opacity-0 motion-safe:scale-[1.06]',
                )}
              />
            ) : null,
          )}
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-kasim-950/90 via-kasim-950/30 to-kasim-950/10"
          />
          <span className="tabular absolute left-6 top-5 text-xs font-medium tracking-[0.16em] text-cotton-100/85">
            {String(active + 1).padStart(2, '0')}
            <span className="text-cotton-100/45"> / {String(links.length).padStart(2, '0')}</span>
          </span>

          {/* Keyed on the page, so the caption settles in afresh each time. */}
          <span key={current.href} className="mega-caption absolute inset-x-0 bottom-0 p-6 xl:p-7">
            <span className="block font-display text-2xl leading-tight text-cotton-50 xl:text-[1.75rem]">
              {current.label}
            </span>
            {current.hint && (
              <span className="mt-2 block max-w-[22rem] text-sm leading-relaxed text-cotton-100/80">
                {current.hint}
              </span>
            )}
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-cotton-50">
              Explore
              <ArrowRight
                className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </span>
        </Link>
      </div>
    </PanelShell>
  );
}

/**
 * The Shop panel: the five kinds of piece as photographs in one row, and the
 * collections in a narrow column beside them with the way into everything.
 *
 * Each tile is one link — photograph, name and its line — so nothing is
 * announced twice. Pointing at a tile lifts its photograph a little; the
 * others stay put. It sits inside the item's <li>, so it follows the trigger in
 * tab order; closing is handled by `DesktopNav` (Escape returns focus to the
 * trigger, tabbing out closes it).
 */
function MegaPanel({ item }: { item: NavItem }) {
  const children = item.children ?? [];
  const pieces = children.filter((c) => c.href.startsWith('/types/'));
  const collections = children.filter((c) => !c.href.startsWith('/types/'));

  return (
    <PanelShell>
      <div className="grid grid-cols-[minmax(0,1fr)_15rem] xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="px-8 py-7 xl:px-10 xl:py-8">
          <p className="eyebrow mega-group" style={{ '--mega-i': 0 } as React.CSSProperties}>
            Shop by piece
          </p>
          <ul className="mt-5 grid grid-cols-5 gap-4 xl:gap-5">
            {pieces.map((c, i) => (
              <li key={c.href} className="mega-group min-w-0" style={{ '--mega-i': 0.5 + i * 0.25 } as React.CSSProperties}>
                <Link
                  href={c.href}
                  className="group/tile block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
                >
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-sm bg-muted">
                    {c.image && (
                      <Image
                        src={c.image}
                        alt=""
                        fill
                        sizes="14rem"
                        className="object-cover transition-transform duration-700 ease-out motion-safe:group-hover/tile:scale-[1.05]"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 ring-1 ring-inset ring-foreground/10"
                    />
                  </span>
                  <span className="mt-3 flex items-start justify-between gap-2">
                    <span className="min-w-0 font-display text-base leading-tight transition-colors group-hover/tile:text-primary xl:text-lg">
                      {c.label}
                    </span>
                    <ArrowRight
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary opacity-0 transition-[opacity,transform] duration-300 motion-safe:-translate-x-1 group-hover/tile:translate-x-0 group-hover/tile:opacity-100"
                    />
                  </span>
                  {c.hint && (
                    <span className="mt-1 line-clamp-2 block text-xs leading-snug text-muted-foreground">{c.hint}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div
          className="mega-group flex flex-col border-l border-border bg-foreground/[0.025] px-7 py-7 xl:py-8"
          style={{ '--mega-i': 1.8 } as React.CSSProperties}
        >
          <p className="eyebrow">Collections</p>
          <ul className="mt-4 border-t border-border/70">
            {collections.map((c) => (
              <li key={c.href} className="border-b border-border/70">
                <Link
                  href={c.href}
                  className="group/col flex min-h-[3rem] items-center justify-between gap-3 text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {c.label}
                  <ArrowRight
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-muted-foreground transition-[color,transform] group-hover/col:text-primary motion-safe:group-hover/col:translate-x-0.5"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={item.href}
            className="group/all mt-auto inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-btn bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-chay-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Shop everything
            <ArrowRight
              aria-hidden="true"
              className="h-4 w-4 transition-transform motion-safe:group-hover/all:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </PanelShell>
  );
}

/** The Heritage panel: its pages as the preview menu, in two columns. */
function ListPanel({ item }: { item: NavItem }) {
  return (
    <PreviewMenu
      eyebrow={item.label}
      links={item.children ?? []}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
          {item.hint && <p className="text-sm text-muted-foreground">{item.hint}</p>}
          <PanelExit href={item.href}>All {item.label}</PanelExit>
        </div>
      }
    />
  );
}

export function DesktopNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const [pointed, setPointed] = useState<number | null>(null);
  const strokeRef = useRef<HTMLSpanElement>(null);
  const [stroke, setStroke] = useState<Stroke>({ x: 0, y: 0, w: 0, shown: false, slide: false });

  const activeIndex = items.findIndex((item) => isActiveHref(item.href, pathname));
  const target = pointed ?? openIndex ?? (activeIndex >= 0 ? activeIndex : null);

  /** Measure the target item and move the stroke under its label. */
  const place = useCallback(() => {
    const frame = strokeRef.current?.offsetParent;
    const el = target === null ? null : itemRefs.current[target];
    if (!frame || !el) {
      setStroke((s) => ({ ...s, shown: false, slide: false }));
      return;
    }
    const box = frame.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const padL = parseFloat(style.paddingLeft) || 0;
    const padR = parseFloat(style.paddingRight) || 0;
    setStroke((s) => ({
      x: r.left - box.left + padL,
      // Where `bottom-1.5` put it inside the item: 6px up from its foot.
      y: r.bottom - box.top - 7,
      w: r.width - padL - padR,
      shown: true,
      // Slide only between two visible positions; appearing, it fades in place.
      slide: s.shown,
    }));
  }, [target]);

  useLayoutEffect(place, [place]);

  // Labels change width when the web font arrives and when the row reflows.
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => place());
    ro.observe(list);
    return () => ro.disconnect();
  }, [place]);

  /** Keyboard focus moves the stroke; a mouse click's focus does not. */
  const onItemFocus = (i: number) => (e: React.FocusEvent<HTMLElement>) => {
    if (e.currentTarget.matches(':focus-visible')) setPointed(i);
  };
  const onItemBlur = () => setPointed(null);

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpenIndex(null), 140);
  };

  useEffect(() => {
    setOpenIndex(null);
  }, [pathname]);

  useEffect(() => {
    if (openIndex === null) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // If focus is inside the panel, closing it would drop focus on <body>.
      // Put it back on the control that opened the panel.
      const focusInside = navRef.current?.contains(document.activeElement);
      setOpenIndex(null);
      if (focusInside) triggerRefs.current[openIndex]?.focus();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpenIndex(null);
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [openIndex]);

  useEffect(() => () => cancelClose(), []);

  /*
    Shown from `lg`, not `md`, and it is a measurement rather than a preference.

    This nav is six items with no hint text and it does not shrink: it is a
    flat 500px at every width it is shown at. At `md` the header row is 720px
    of content, and 500 of it went to the nav and ~220 to the controls — so the
    wordmark, which is the only `min-w-0` item in the row, absorbed the entire
    deficit and rendered at **0 to 47 pixels** on every tablet and small laptop
    between 768px and 1023px. The shop's name was, in practice, not on its own
    header at those widths.

    Below `lg` the drawer carries the same six items with their hints, which is
    a better version of this menu anyway on a touch screen.
  */
  return (
    <nav ref={navRef} className="hidden lg:block" aria-label="Main">
      {/* Not `relative`: a positioned list would become the panels'
          containing block and squeeze them to the nav's own width. */}
      <ul ref={listRef} className="flex items-center" onMouseLeave={() => setPointed(null)}>
        {items.map((item, i) => {
          const isActive = isActiveHref(item.href, pathname);
          const hasChildren = Boolean(item.children?.length);
          const isMega = hasChildren && Boolean(item.mega);
          const isOpen = openIndex === i;

          return (
            <li
              key={item.href}
              // Panels are positioned against the header row, so an item with
              // one must not be a positioned ancestor itself.
              className={hasChildren ? undefined : 'relative'}
              onBlur={
                hasChildren
                  ? (e) => {
                      // Keyboard users tabbing out of an open panel should not
                      // leave it hanging over the page.
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setOpenIndex((current) => (current === i ? null : current));
                      }
                    }
                  : undefined
              }
              onMouseEnter={() => {
                setPointed(i);
                if (!hasChildren) return;
                cancelClose();
                setOpenIndex(i);
              }}
              onMouseLeave={hasChildren ? scheduleClose : undefined}
            >
              {hasChildren ? (
                <button
                  type="button"
                  ref={(el) => {
                    triggerRefs.current[i] = el;
                    itemRefs.current[i] = el;
                  }}
                  onFocus={onItemFocus(i)}
                  onBlur={onItemBlur}
                  aria-expanded={isOpen}
                  aria-haspopup="true"
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                  className={cn(
                    'group/nav relative flex h-11 items-center gap-1 whitespace-nowrap rounded-sm px-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.1em] transition-colors xl:px-3 xl:text-[0.75rem] xl:tracking-[0.14em]',
                    'hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isActive ? 'text-primary' : 'text-foreground/80',
                  )}
                >
                  {item.label}
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform duration-200', isOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                  {/* The gliding stroke also parks here while the menu is open:
                      an open dropdown without its trigger marked reads as a
                      panel floating under the wrong item. */}
                  <NavRule shown={isActive} />
                </button>
              ) : (
                <Link
                  href={item.href}
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
                  onFocus={onItemFocus(i)}
                  onBlur={onItemBlur}
                  className={cn(
                    // Two-word labels ("The Process", "Our Story", "Visit Us")
                    // wrap onto a second line as soon as the row is tight,
                    // which makes a 44px nav item 60px tall and drags the
                    // whole header with it. They are labels; they do not wrap.
                    'group/nav relative flex h-11 items-center whitespace-nowrap rounded-sm px-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.1em] transition-colors xl:px-3 xl:text-[0.75rem] xl:tracking-[0.14em]',
                    'hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isActive ? 'text-primary' : 'text-foreground/80',
                  )}
                >
                  {item.label}
                  <NavRule shown={isActive} />
                </Link>
              )}

              {isMega && isOpen && <MegaPanel item={item} />}

              {hasChildren && !isMega && isOpen && <ListPanel item={item} />}
            </li>
          );
        })}
        <li aria-hidden="true" className="contents">
          <GlidingStroke stroke={stroke} strokeRef={strokeRef} />
        </li>
      </ul>
    </nav>
  );
}
