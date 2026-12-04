"use client";

/**
 * @author: @dorianbaffier
 * @description: Save Button
 * @version: 1.0.0
 * @date: 2026-10-21
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export interface SaveButtonProps {
  saved: boolean;
  /** Pressed: save, or take it off again. The caller owns the real work. */
  onToggle: () => void;
  labels: { save: string; saved: string; savedNote: string; removedNote: string; view: string; undo: string };
  /** Which line the strip under the button shows, if any. */
  note: "saved" | "removed" | null;
  viewHref: string;
  disabled?: boolean;
  className?: string;
}

/** A bookmark whose ink drops in from the top like a ribbon when saved. */
function Ribbon({
  saved,
  reduceMotion,
}: {
  saved: boolean;
  reduceMotion: boolean;
}) {
  const clip = useId();
  let ribbonTransition: object = { duration: 0.18, ease: EASE_OUT };
  if (reduceMotion) {
    ribbonTransition = { duration: 0 };
  } else if (saved) {
    ribbonTransition = { type: "spring", stiffness: 520, damping: 24 };
  }
  return (
    <svg
      aria-hidden
      className="size-4 overflow-visible"
      fill="none"
      viewBox="0 0 16 16"
    >
      <defs>
        <clipPath id={clip}>
          <path d="M3.5 2.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v11.2l-4.5-3-4.5 3z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <motion.rect
          animate={{ y: saved ? 0 : -16 }}
          className="fill-current"
          height="16"
          initial={false}
          transition={ribbonTransition}
          width="16"
          x="0"
          y="0"
        />
      </g>
      <path
        className="stroke-current"
        d="M3.5 2.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v11.2l-4.5-3-4.5 3z"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export default function SaveButton({
  saved,
  onToggle,
  labels,
  note,
  viewHref,
  disabled = false,
  className,
}: SaveButtonProps) {
  const reduceMotion = Boolean(useReducedMotion());
  const swap = reduceMotion ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT };
  const noteRef = useRef<HTMLDivElement>(null);
  // At the foot of a phone's window the new line may open under the action bar.
  useEffect(() => {
    if (!note) return;
    noteRef.current?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [note, reduceMotion]);

  const link =
    "inline-flex min-h-[2.75rem] shrink-0 items-center rounded-btn px-3 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    // No box of its own: the button and its note are items of the caller's wrapping row.
    <div className={cn("contents", className)}>
      <button
        aria-pressed={saved}
        className={cn(
          "inline-flex h-11 items-center justify-center gap-2 rounded-btn border px-4 text-sm font-semibold outline-none",
          "transition-colors duration-swift ease-swift",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "disabled:opacity-60",
          saved
            ? "border-primary bg-primary/10 text-primary"
            : "border-input bg-card text-foreground hover:border-primary hover:text-primary"
        )}
        disabled={disabled}
        onClick={onToggle}
        type="button"
      >
        <Ribbon reduceMotion={reduceMotion} saved={saved} />
        <span className="relative inline-flex overflow-hidden">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: saved ? -14 : 14, opacity: 0 }}
              initial={{ y: saved ? 14 : -14, opacity: 0 }}
              key={saved ? "saved" : "save"}
              transition={swap}
            >
              {saved ? labels.saved : labels.save}
            </motion.span>
          </AnimatePresence>
        </span>
      </button>

      {/* A line of its own under the row, so it covers nothing. */}
      <div aria-live="polite" className="flex basis-full scroll-mb-24 justify-end empty:absolute" ref={noteRef}>
        <AnimatePresence>
          {note && (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="flex w-max max-w-[min(20rem,80vw)] items-center gap-1 rounded-xl border border-border bg-card py-0.5 pl-3 pr-1 text-card-foreground shadow-[0_8px_24px_-8px_rgb(60_25_15/0.35)]"
              exit={{ opacity: 0, y: 4, transition: { duration: 0.12 } }}
              initial={{ opacity: 0, y: 6 }}
              transition={swap}
            >
              <span className="text-sm text-muted-foreground">
                {note === "saved" ? labels.savedNote : labels.removedNote}
              </span>
              {note === "saved" ? (
                <Link className={link} href={viewHref}>
                  {labels.view}
                </Link>
              ) : (
                <button className={link} onClick={onToggle} type="button">
                  {labels.undo}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
