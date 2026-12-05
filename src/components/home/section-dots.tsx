'use client';

import { useEffect, useState } from 'react';
import { scrollTo, scrollToTop } from '@/lib/smooth-scroll';
import { cn } from '@/lib/utils';

/**
 * Where you are on the home page, and a way to jump: one dot per section down the
 * right edge, the current one filled, its name shown on hover or keyboard focus.
 *
 * Desktop with a mouse only (`xl` and a fine pointer). Below that the page margin
 * is too narrow to hold a 24px target without sitting on the content, and a
 * thumb scrolls faster than it can aim.
 *
 * A section that did not render (no recent colours, say) gets no dot. Sections
 * stream in, so the list is read again whenever the page changes height.
 */
export function SectionDots({ sections }: { sections: readonly { id: string; label: string }[] }) {
  const [present, setPresent] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;

    const measure = () => {
      frame = 0;
      const found = sections.flatMap((s) => {
        const el = document.getElementById(s.id);
        const box = el?.getBoundingClientRect();
        return box && box.height > 0 ? [{ id: s.id, top: box.top }] : [];
      });
      setPresent((was) => (was.join() === found.map((f) => f.id).join() ? was : found.map((f) => f.id)));

      // The last section whose top has passed the upper part of the window; at the
      // very foot of the page the last one, which may be too short to get there.
      const atFoot = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const passed = found.filter((f) => f.top <= window.innerHeight * 0.4);
      setCurrent((atFoot ? found.at(-1) : (passed.at(-1) ?? found[0]))?.id ?? null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [sections]);

  const shown = sections.filter((s) => present.includes(s.id));
  if (shown.length < 2) return null;

  return (
    <nav
      aria-label="Page sections"
      className="fixed right-1.5 top-1/2 z-30 hidden -translate-y-1/2 xl:[@media(hover:hover)_and_(pointer:fine)]:block"
    >
      <ul className="flex flex-col">
        {shown.map((section, i) => {
          const isCurrent = section.id === current;
          return (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                aria-current={isCurrent ? 'location' : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  // Through the shared scroller, so it does not fight Lenis and
                  // jumps without animation under reduced motion.
                  if (i === 0) scrollToTop();
                  else scrollTo(`#${section.id}`, { offset: -64 });
                }}
                className="group relative grid h-6 w-6 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-2.5 w-2.5 rounded-full border transition-[background-color,border-color,transform] duration-swift ease-swift motion-reduce:transition-none',
                    isCurrent
                      ? 'scale-110 border-primary bg-primary ring-2 ring-background'
                      : 'border-foreground/60 bg-background group-hover:border-primary',
                  )}
                />
                <span className="pointer-events-none absolute right-full mr-2 whitespace-nowrap rounded-sm border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground opacity-0 shadow-sm transition-opacity duration-swift group-hover:opacity-100 group-focus-visible:opacity-100">
                  {section.label}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
