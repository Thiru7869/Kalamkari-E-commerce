"use client";

/**
 * @author: @dorianbaffier
 * @description: Location Picker
 * @version: 1.0.0
 * @date: 2026-10-22
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { LocateFixed } from "lucide-react";
import { animate, type MotionValue, motion, useMotionValue, useReducedMotion } from "motion/react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const GLIDE = { type: "spring", stiffness: 260, damping: 32 } as const;
const KEY_STEP = 40;
/** How far the drawing can be pushed from its resting place, each way. */
const REACH = { x: 100, y: 44 };

export interface LocationPickerProps {
  /** Accessible name of the drawing. */
  label: string;
  /** Written under the drawing's store mark and river. */
  place: { name: string; river: string };
  /** Says plainly that this is not a map. */
  note: string;
  recentreLabel: string;
  /** The address and what can be done with it. */
  children: ReactNode;
  className?: string;
}

const clamp = (v: number, limit: number) => Math.min(limit, Math.max(-limit, v));

/** A drawing of the store beside its river. Not a map: no street, bearing or distance is claimed. */
function Drawing({ place, x, y }: { place: LocationPickerProps["place"]; x: MotionValue<number>; y: MotionValue<number> }) {
  const river = "M-420 -66 C-300 -102 -200 -38 -90 -62 S 110 -98 420 -58";
  return (
    // Scaled by height alone (the narrow viewBox with `meet`): a wider frame shows
    // more of the drawing to each side and never crops the two names off.
    <svg aria-hidden="true" className="block size-full" preserveAspectRatio="xMidYMid meet" viewBox="-8 -128 16 256">
      <defs>
        <pattern height="24" id="store-weave" patternUnits="userSpaceOnUse" width="24">
          <path className="fill-brass-600/25" d="M12 9l3 3-3 3-3-3z" />
        </pattern>
      </defs>
      <motion.g style={{ x, y }}>
        <rect fill="url(#store-weave)" height="440" width="840" x="-420" y="-220" />
        <path className="stroke-indigo-200" d={river} fill="none" strokeLinecap="round" strokeWidth="34" />
        <path className="stroke-cotton-50" d={river} fill="none" strokeDasharray="14 18" strokeLinecap="round" strokeWidth="2" />
        <text className="fill-kasim-700 font-display text-[14px] italic" textAnchor="middle" x="0" y="-98">
          {place.river}
        </text>
        <path className="stroke-chay-700/60" d="M46 40 C86 24 62 -16 92 -50" fill="none" strokeDasharray="2 7" strokeLinecap="round" strokeWidth="3" />
        {/* The house, its roof under the point of the pin. */}
        <g transform="translate(0 66)">
          <path className="fill-chay-700" d="M-46 -34 0 -64 46 -34Z" />
          <rect className="fill-cotton-50 stroke-chay-700" height="40" strokeWidth="2" width="76" x="-38" y="-34" />
          <path className="fill-chay-900" d="M-9 6v-18a9 9 0 0 1 18 0v18Z" />
          <rect className="fill-brass-400" height="11" width="11" x="-29" y="-23" />
          <rect className="fill-brass-400" height="11" width="11" x="18" y="-23" />
          <text className="fill-kasim-900 font-display text-[14px] font-semibold" textAnchor="middle" y="28">
            {place.name}
          </text>
        </g>
      </motion.g>
    </svg>
  );
}

function Pin({ lifted, spring }: { lifted: boolean; spring: object }) {
  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2">
      {/* The shadow stays on the street while the pin lifts away from it. */}
      <motion.span
        animate={{
          opacity: lifted ? 0.18 : 0.38,
          scaleX: lifted ? 0.6 : 1,
        }}
        className="absolute -top-[0.1875rem] -left-2 block h-[0.375rem] w-4 rounded-[50%] bg-kasim-950 blur-[1px]"
        initial={false}
        transition={spring}
      />
      <motion.div
        animate={{ y: lifted ? -14 : 0 }}
        className="absolute bottom-0 -left-[0.875rem]"
        initial={false}
        transition={spring}
      >
        <svg
          aria-hidden="true"
          className="block h-[2.375rem] w-[1.75rem] drop-shadow-[0_2px_3px_rgb(0_0_0/0.25)]"
          viewBox="0 0 28 38"
        >
          <path
            className="fill-chay-700"
            d="M14 37 L8.5 23.5 A12.5 12.5 0 1 1 19.5 23.5 Z"
          />
          <circle
            className="fill-cotton-50"
            cx="14"
            cy="13"
            r="4.5"
          />
        </svg>
      </motion.div>
    </div>
  );
}

/**
 * Drag the drawing under the pin: the pin lifts off its shadow while you move,
 * and the drawing glides back so the pin comes to rest on the store.
 */
export default function LocationPicker({ label, place, note, recentreLabel, children, className }: LocationPickerProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [lifted, setLifted] = useState(false);
  const drag = useRef({ x: 0, y: 0, ox: 0, oy: 0, on: false });
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(
    () => () => {
      x.stop();
      y.stop();
    },
    [x, y]
  );

  const home = () => {
    if (reduceMotion) {
      x.set(0);
      y.set(0);
      setLifted(false);
      return;
    }
    animate(x, 0, GLIDE);
    animate(y, 0, { ...GLIDE, onComplete: () => setLifted(false) });
  };

  const onDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    x.stop();
    y.stop();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, ox: x.get(), oy: y.get(), on: true };
  };

  const onMove = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d.on) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (Math.hypot(dx, dy) < 4 && !lifted) return;
    setLifted(true);
    x.set(clamp(d.ox + dx, REACH.x));
    y.set(clamp(d.oy + dy, REACH.y));
  };

  const onUp = () => {
    if (!drag.current.on) return;
    drag.current.on = false;
    home();
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    x.set(clamp(x.get() + move[0], REACH.x));
    y.set(clamp(y.get() + move[1], REACH.y));
    setLifted(true);
  };

  const spring = reduceMotion ? { duration: 0 } : { type: "spring" as const, duration: 0.42, bounce: 0.35, ease: EASE_OUT };

  return (
    <div className={cn("w-full overflow-hidden rounded-xl border border-border bg-card p-2", className)}>
      <div className="relative">
        <button
          aria-label={`${label}. ${note}`}
          className="relative block h-64 w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-lg bg-cotton-100 outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          onKeyDown={onKey}
          onPointerCancel={onUp}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          type="button"
        >
          <Drawing place={place} x={x} y={y} />
          <Pin lifted={lifted} spring={spring} />
        </button>
        <button
          aria-label={recentreLabel}
          className="absolute bottom-3 right-3 flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
          onClick={home}
          type="button"
        >
          <LocateFixed aria-hidden className="size-4" />
        </button>
      </div>
      <p className="px-3 pt-3 text-sm text-muted-foreground">{note}</p>
      <div className="px-3 pb-2 pt-3">{children}</div>
    </div>
  );
}
