'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Eye } from 'lucide-react';
import { QuickAdd } from '@/components/shop/quick-add';
import { cn, formatPrice } from '@/lib/utils';

export type ShowcasePiece = {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  image: string;
  category: string | null;
  artisan: string | null;
  craftDays: number | null;
  summary: string | null;
  stock: number;
  fabric: string | null;
  rating: { average: number; count: number } | null;
  /** Up to four photographs, for the quick view. */
  images: string[];
  /** The description's first paragraph. */
  description: string;
  dyes: string[];
  dimensions: string | null;
  motifs: string[];
};

// The window is fetched when first opened, not with the home page.
const QuickView = dynamic(() => import('./quick-view').then((m) => m.QuickView), { ssr: false });

/** A plain click opens the quick view; a new-tab click keeps the link. */
function plainClick(e: React.MouseEvent) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

/** How long a mouse rests on a grid piece before its quick view opens. */
const HOVER_OPEN = 1000;

/*
 * One row's picture height, from the window, so the grid's three rows — and
 * with them the whole view — fit one screen. The large frame takes the grid's
 * height (its column stretches to the row); on a window too short for that it
 * is capped at the window and stays put (`sticky`) while the grid scrolls.
 */
// Inline CSS, not a Tailwind class: the spaces around `-` are required.
const ROW = 'clamp(5rem, calc((100svh - 37rem) / 3), 12rem)';

/**
 * One view of the shelf: a large frame on the left showing one of the view's
 * pieces, and all of them in a 3 × 3 grid beside it. The frame does not move on
 * its own (the hero is the one thing on the home page that does).
 * Hovering or focusing a piece in the grid shows it in the frame; resting the
 * mouse on it for a second, a click, or Enter opens its quick view. The change is
 * not announced. Every piece is in the grid as a link, so nothing exists only in the
 * frame.
 */
export function ShelfShowcase({ pieces, eager = false }: { pieces: ShowcasePiece[]; eager?: boolean }) {
  const [active, setActive] = useState(0);
  const [viewing, setViewing] = useState<ShowcasePiece | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  // The window has no Radix trigger, so it hands focus back to whatever opened it.
  const opener = useRef<HTMLElement | null>(null);
  const openView = (p: ShowcasePiece, from: HTMLElement) => {
    clearHover();
    opener.current = from;
    setViewing(p);
    setViewOpen(true);
  };

  /*
    Resting a mouse on a grid piece for a second opens its quick view.
    Passing over the grid opens nothing (leaving cancels the timer), only a
    pointer that can hover does it, and the piece just closed is not reopened
    by the pointer still resting on it: it has to leave first.
  */
  const hoverTimer = useRef<number | undefined>(undefined);
  const justClosed = useRef<string | null>(null);
  const clearHover = () => window.clearTimeout(hoverTimer.current);
  /*
    Only the mouse moving arms it. Scrolling slides pieces under a pointer that
    has not moved, which fires pointerenter (and, in some browsers, a synthetic
    move with no distance); neither counts, and any scroll disarms a pending
    timer and blocks arming for a moment after it.
  */
  const armedFor = useRef<string | null>(null);
  const lastScroll = useRef(0);
  const hoverIn = (p: ShowcasePiece, e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || viewOpen || justClosed.current === p.id) return;
    if (e.movementX === 0 && e.movementY === 0) return;
    if (performance.now() - lastScroll.current < 400) return;
    if (armedFor.current === p.id) return;
    const target = e.currentTarget.querySelector<HTMLElement>('a') ?? e.currentTarget;
    clearHover();
    armedFor.current = p.id;
    hoverTimer.current = window.setTimeout(() => {
      armedFor.current = null;
      openView(p, target);
    }, HOVER_OPEN);
  };
  useEffect(() => {
    const onScroll = () => {
      lastScroll.current = performance.now();
      window.clearTimeout(hoverTimer.current);
      armedFor.current = null;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onScroll);
    };
  }, []);
  const hoverOut = (p: ShowcasePiece) => {
    clearHover();
    armedFor.current = null;
    if (!viewOpen && justClosed.current === p.id) justClosed.current = null;
  };
  useEffect(() => clearHover, []);

  if (pieces.length === 0) return null;
  const main = pieces[active] ?? pieces[0];
  const detail = [
    main.artisan && `Painted by ${main.artisan}`,
    (main.craftDays ?? 0) > 0 && `${main.craftDays} days of hand-work`,
  ].filter(Boolean);

  return (
    <div
      className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8"
    >
      {/* ---- The large frame -------------------------------------------------- */}
      <div className="min-w-0">
        <div className="relative flex aspect-[4/5] flex-col overflow-hidden rounded-sm bg-muted max-sm:-mx-5 max-sm:rounded-none sm:aspect-[4/3] lg:sticky lg:top-24 lg:aspect-auto lg:h-[min(100%,calc(100svh-7rem))]">
          {pieces.map((p, i) => (
            <Image
              key={p.id}
              src={p.image}
              alt=""
              fill
              priority={eager && i === 0}
              sizes="(min-width: 1024px) 38vw, 100vw"
              className={cn(
                'object-cover transition-opacity duration-700 ease-out motion-reduce:transition-none',
                i === active ? 'opacity-100' : 'opacity-0',
              )}
            />
          ))}

          {/* What is in the frame, over a veil so the text always reads. */}
          <div className="relative mt-auto bg-gradient-to-t from-kasim-950/85 via-kasim-950/45 to-transparent px-5 pb-5 pt-20 text-cotton-50 sm:px-6">
            <div key={main.id} className="brief-line">
              {main.category && (
                <p className="font-inscription text-xs uppercase tracking-[0.16em]">{main.category}</p>
              )}
              <h3 className="mt-1 font-display text-2xl leading-tight sm:text-3xl">
                <Link
                  href={`/product/${main.slug}`}
                  className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50"
                >
                  {main.name}
                </Link>
              </h3>
              {detail.length > 0 && <p className="mt-1 text-sm">{detail.join(' · ')}</p>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p className="tabular text-xl font-semibold">
                {formatPrice(main.price)}
                {main.compareAtPrice != null && main.compareAtPrice > main.price && (
                  <s className="ml-2 text-sm font-normal">{formatPrice(main.compareAtPrice)}</s>
                )}
              </p>
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => openView(main, e.currentTarget)}
                  className="inline-flex h-11 items-center gap-2 rounded-sm border border-cotton-50/70 px-4 text-sm font-semibold text-cotton-50 transition-colors hover:bg-cotton-50 hover:text-kasim-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  View
                  <span className="sr-only">: {main.name}</span>
                </button>
                <QuickAdd productId={main.id} productName={main.name} wide />
              </div>
            </div>
          </div>

          {/* One segment per piece: where the frame is in the view. */}
          <div aria-hidden="true" className="absolute inset-x-5 top-4 flex gap-1 sm:inset-x-6">
            {pieces.map((p, i) => (
              <span key={p.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-cotton-50/35">
                <span
                  className={cn(
                    'block h-full bg-cotton-50',
                    i < active && 'w-full',
                    i > active && 'w-0',
                    i === active && 'w-full',
                  )}
                />
              </span>
            ))}
          </div>

        </div>
      </div>

      {viewing && <QuickView
          piece={viewing}
          open={viewOpen}
          onOpenChange={(o) => {
            setViewOpen(o);
            if (!o) justClosed.current = viewing.id;
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
        />}

      {/* ---- Every piece of the view ---------------------------------------- */}
      <ul
        aria-label="Pieces"
        className="grid min-w-0 grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-5 lg:gap-y-5"
      >
        {pieces.map((p, i) => (
          <li
            key={p.id}
            className="flex min-w-0 flex-col"
            onPointerEnter={() => setActive(i)}
            onPointerMove={(e) => hoverIn(p, e)}
            onPointerLeave={() => hoverOut(p)}
            onFocus={() => setActive(i)}
          >
            <div className="group relative">
            <Link
              href={`/product/${p.slug}`}
              onClick={(e) => {
                if (!plainClick(e)) return;
                e.preventDefault();
                openView(p, e.currentTarget);
              }}
              className="block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span
                className={cn(
                  'relative block aspect-square overflow-hidden rounded-sm bg-muted ring-offset-2 ring-offset-background transition-shadow sm:aspect-[4/3] lg:aspect-auto lg:h-[var(--row-h)]',
                  i === active && 'ring-2 ring-primary',
                )}
                style={{ ['--row-h' as string]: ROW }}
              >
                <Image
                  src={p.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 17vw, 31vw"
                  className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.04]"
                />
              </span>
              <span className="mt-2 line-clamp-1 text-xs font-medium leading-snug group-hover:text-primary sm:text-sm">
                {p.name}
              </span>
              <span className="sr-only">, quick view</span>
            </Link>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 lg:h-9">
              <span className="tabular text-xs text-muted-foreground sm:text-sm">{formatPrice(p.price)}</span>
              <QuickAdd productId={p.id} productName={p.name} iconOnly className="max-sm:hidden" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
