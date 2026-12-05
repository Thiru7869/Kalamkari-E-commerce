"use client";

/**
 * @author: @dorianbaffier
 * @description: Smooth Drawer
 * @version: 2.0.0
 * @date: 2026-10-16
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { ChevronUp } from "lucide-react";
import { useReducedMotion } from "motion/react";
import Image from "next/image";
import { type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

export interface OrderItem {
  id: string;
  name: string;
  image: string;
  /** Under the name, e.g. the quantity. */
  detail?: string;
  /** The line total, already formatted. Money is never calculated here. */
  amount: string;
}

export interface SmoothDrawerProps {
  title: string;
  description: string;
  items: OrderItem[];
  /** Subtotal, shipping and the like, already formatted. */
  rows: { label: string; value: string }[];
  total: { label: string; value: string };
  triggerLabel: string;
  /** Closes the sheet. It never places or pays for anything. */
  closeLabel: string;
  detailsLabel: { show: string; hide: string };
  triggerClassName?: string;
}

/** Visible height of the sheet at its first snap point. */
const PEEK_HEIGHT = 216;
/** Tallest the sheet gets, and the gap it keeps from the top of the screen. */
const MAX_SHEET_HEIGHT = 680;
const TOP_GAP = 24;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export default function SmoothDrawer({
  title,
  description,
  items,
  rows,
  total,
  triggerLabel,
  closeLabel,
  detailsLabel,
  triggerClassName,
}: SmoothDrawerProps) {
  const [isOpen, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(0);
  const detailsRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const measure = () => setViewportHeight(window.innerHeight);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Vaul measures snap points from the top of the window, so the sheet is
  // given an explicit height and the peek point is offset by the gap above it.
  const sheetHeight = Math.max(
    PEEK_HEIGHT,
    Math.min(MAX_SHEET_HEIGHT, viewportHeight - TOP_GAP)
  );
  const snapPoints = useMemo(
    () => [`${PEEK_HEIGHT + Math.max(0, viewportHeight - sheetHeight)}px`, 1],
    [viewportHeight, sheetHeight]
  );

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setExpanded(false);
  };

  const clearDragStyles = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const details = detailsRef.current;
    if (details) {
      details.style.transition = "";
      details.style.opacity = "";
      details.style.translate = "";
    }
  }, []);

  // Hand the details back to their class-driven transition.
  const setSnap = (next: boolean) => {
    clearDragStyles();
    setExpanded(next);
  };

  // While Vaul drags the sheet, the details track its position directly.
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const sheet = event.currentTarget;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const details = detailsRef.current;
      if (!(details && sheet.classList.contains("vaul-dragging"))) {
        return;
      }
      const peekTop = window.innerHeight - PEEK_HEIGHT;
      const fullTop = window.innerHeight - sheetHeight;
      const top = sheet.getBoundingClientRect().top;
      const progress = clamp01((peekTop - top) / (peekTop - fullTop || 1));
      details.style.transition = "none";
      details.style.opacity = String(progress);
      details.style.translate = reduceMotion
        ? ""
        : `0 ${Math.round((1 - progress) * 12)}px`;
    });
  };

  return (
    <Drawer
      activeSnapPoint={snapPoints[expanded ? 1 : 0]}
      fadeFromIndex={0}
      onOpenChange={handleOpenChange}
      open={isOpen}
      setActiveSnapPoint={(point) => setSnap(point === 1)}
      shouldScaleBackground={false}
      snapPoints={snapPoints}
    >
      <DrawerTrigger
        className={cn(
          "inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-btn border border-input bg-card px-4 text-sm font-semibold outline-none transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
          triggerClassName
        )}
        type="button"
      >
        {triggerLabel}
        <ChevronUp aria-hidden="true" className="size-4" />
      </DrawerTrigger>
      <DrawerContent
        className={cn(
          "mx-auto w-full max-w-[28rem] rounded-t-xl border border-b-0 border-border bg-card text-card-foreground outline-none",
          // Swap the stock wide handle for a small pill.
          "!mb-0 !mt-0 [&>div:first-child]:hidden"
        )}
        onPointerCancel={clearDragStyles}
        onPointerMove={handlePointerMove}
        onPointerUp={clearDragStyles}
        style={{ height: sheetHeight }}
      >
        <div className="flex h-full flex-col">
          <div aria-hidden="true" className="flex h-6 shrink-0 items-center justify-center">
            <span className="h-1 w-9 rounded-full bg-border" />
          </div>

          <div className="shrink-0 px-5 pt-1">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <DrawerTitle className="font-display text-lg font-semibold">{title}</DrawerTitle>
                <DrawerDescription className="mt-1 text-sm text-muted-foreground">{description}</DrawerDescription>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm text-muted-foreground">{total.label}</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums">{total.value}</p>
              </div>
            </div>

            <button
              className="mt-4 flex h-11 w-full items-center justify-center rounded-btn bg-primary text-sm font-semibold text-primary-foreground outline-none transition-colors hover:bg-chay-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => handleOpenChange(false)}
              type="button"
            >
              {closeLabel}
            </button>

            <button
              aria-expanded={expanded}
              className="mt-1 flex h-11 w-full items-center justify-center gap-1.5 rounded-btn text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setSnap(!expanded)}
              type="button"
            >
              {expanded ? detailsLabel.hide : detailsLabel.show}
              <ChevronUp
                aria-hidden="true"
                className={cn("size-4 transition-transform duration-300 ease-kalam motion-reduce:transition-none", expanded && "rotate-180")}
              />
            </button>
          </div>

          <div
            className={cn(
              "min-h-0 flex-1 px-5 pb-6",
              "transition-[opacity,transform] duration-300 ease-kalam motion-reduce:translate-y-0",
              expanded ? "translate-y-0 overflow-y-auto opacity-100" : "translate-y-3 overflow-hidden opacity-0"
            )}
            data-lenis-prevent
            inert={!expanded}
            ref={detailsRef}
          >
            <div className="border-t border-border pt-4">
              <ul className="space-y-3">
                {items.map((item) => (
                  <li className="flex items-center gap-3" key={item.id}>
                    <span className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                      <Image alt="" className="object-cover" fill sizes="64px" src={item.image} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium">{item.name}</p>
                      {item.detail ? <p className="text-sm text-muted-foreground">{item.detail}</p> : null}
                    </div>
                    <span className="text-sm tabular-nums">{item.amount}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-5 space-y-1.5 text-sm tabular-nums">
                {rows.map((row) => (
                  <div className="flex justify-between text-muted-foreground" key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-border pt-2 font-semibold">
                  <dt>{total.label}</dt>
                  <dd>{total.value}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
