'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Renders its children only once the reader is nearly there, so a lazily
 * imported piece is not fetched for a visitor who never scrolls to it. The box
 * keeps its place meanwhile.
 */
export function WhenNear({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (!('IntersectionObserver' in window)) {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: '300px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div ref={ref} className={className}>
      {near ? children : null}
    </div>
  );
}
