'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * One scrolling row of pieces with arrows, the way the big marketplaces show
 * "related" work: a single row instead of a tall grid. The row is a plain
 * scroller, so touch, trackpad and keyboard scrolling all work without script;
 * the arrows are an addition for a mouse. Items size themselves (the caller's
 * `li` classes); the arrows page by most of a row.
 */
export function ProductRail({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const sync = useCallback(() => {
    const el = row.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    sync();
    const el = row.current;
    if (!el) return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sync]);

  const page = (dir: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const arrow =
    'absolute top-[32%] z-10 hidden h-11 w-11 items-center justify-center rounded-full border border-border bg-background shadow-md transition-opacity hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex';

  return (
    <div className={cn('relative', className)}>
      <ul
        ref={row}
        aria-label={label}
        onScroll={sync}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 no-scrollbar motion-reduce:scroll-auto"
      >
        {children}
      </ul>
      <button type="button" onClick={() => page(-1)} disabled={edge.start} aria-label="Previous pieces" className={cn(arrow, '-left-3', edge.start && 'pointer-events-none opacity-0')}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => page(1)} disabled={edge.end} aria-label="Next pieces" className={cn(arrow, '-right-3', edge.end && 'pointer-events-none opacity-0')}>
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
