'use client';

import { Pause, Play } from 'lucide-react';
import { CYCLE_MS } from './use-auto-cycle';

/**
 * Pause and play for a section that moves by itself, with a bar showing the time
 * left on the current choice. Anything that moves for more than five seconds
 * needs a way to stop it (WCAG 2.2.2). Painted in the surrounding ink.
 */
export function CycleControl({
  active,
  running,
  paused,
  onToggle,
  label,
}: {
  active: number;
  running: boolean;
  paused: boolean;
  onToggle: () => void;
  /** What is moving, e.g. "colours". */
  label: string;
}) {
  const Icon = paused ? Play : Pause;
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="relative h-0.5 w-16 overflow-hidden rounded-full">
        <span className="absolute inset-0 bg-current opacity-25" />
        {running && (
          <span
            key={active}
            className="cycle-fill absolute inset-0 origin-left bg-current"
            style={{ animationDuration: `${CYCLE_MS}ms` }}
          />
        )}
      </span>
      <button
        type="button"
        onClick={onToggle}
        aria-label={paused ? `Play the ${label}` : `Pause the ${label}`}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-current/30 transition-colors hover:bg-current/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Icon aria-hidden="true" className="h-4 w-4" />
      </button>
    </span>
  );
}
