'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '@/components/layout/use-media-query';

/** How long each stop stays before the next one takes over. */
export const CYCLE_MS = 5000;

/**
 * A section that steps through its choices on its own (the owner's choice for
 * the heritage line and the colours, 2026-12-02).
 *
 * It waits while a mouse is over the section, while keyboard focus is inside it,
 * while it is off screen or the tab is hidden, and never moves under reduced
 * motion. When the mouse leaves, it starts again from the first choice. A tap or
 * the pause button stops it until the visitor starts it again, and then nothing
 * is reset behind their back.
 */
export function useAutoCycle<T extends HTMLElement>(count: number) {
  const ref = useRef<T>(null);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabShown, setTabShown] = useState(true);

  const running = count > 1 && !reduced && !paused && !held && !focused && visible && tabShown;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A fifth is enough: on a phone these sections are taller than the screen.
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    const onVisibility = () => setTabShown(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setActive((i) => (i + 1) % count), CYCLE_MS);
    return () => window.clearTimeout(timer);
  }, [running, active, count]);

  const toggle = useCallback(() => setPaused((p) => !p), []);
  const stop = useCallback(() => setPaused(true), []);

  /** Spread onto the section, with `ref`. */
  const bind = {
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') setHeld(true);
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      setHeld(false);
      if (!paused) setActive(0);
    },
    onFocus: (e: React.FocusEvent) => {
      if (e.target.matches(':focus-visible')) setFocused(true);
    },
    onBlur: (e: React.FocusEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
    },
  };

  return { ref, bind, active, setActive, running, paused, toggle, stop, moves: count > 1 && !reduced };
}
