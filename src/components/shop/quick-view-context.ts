'use client';

import { createContext } from 'react';

export type QuickViewControls = {
  open: (id: string, from: HTMLElement) => void;
  /** Warm the window's code as soon as somebody reaches for it. */
  prepare: () => void;
};

/** Present only inside a listing that offers a quick view. */
export const QuickViewContext = createContext<QuickViewControls | null>(null);
