'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { QuickViewPiece } from '@/lib/quick-view';
import { QuickViewContext } from './quick-view-context';

const loadQuickView = () => import('./quick-view').then((m) => m.QuickView);
// The window is fetched when first reached for, not with the listing.
const QuickView = dynamic(loadQuickView, { ssr: false });

type Detail = { state: 'loading' } | { state: 'error' } | { state: 'ready'; piece: QuickViewPiece };

/**
 * One quick view for one listing. The window opens at once from what the cards
 * already hold, then reads the rest of the piece. Previous and next walk the
 * pieces on this page; closing returns focus to the button that opened it.
 */
export function QuickViewProvider({
  pieces,
  children,
}: {
  pieces: QuickViewPiece[];
  children: React.ReactNode;
}) {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const opener = useRef<HTMLElement | null>(null);
  const pending = useRef(new Set<string>());

  const read = useCallback(async (piece: QuickViewPiece) => {
    if (pending.current.has(piece.id)) return;
    pending.current.add(piece.id);
    const put = (detail: Detail) => setDetails((all) => ({ ...all, [piece.id]: detail }));
    put({ state: 'loading' });
    try {
      const response = await fetch(`/api/quick-view/${encodeURIComponent(piece.slug)}`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      put({ state: 'ready', piece: (await response.json()) as QuickViewPiece });
    } catch {
      put({ state: 'error' });
    } finally {
      pending.current.delete(piece.id);
    }
  }, []);

  // Read again on every opening: stock and price may have moved.
  const show = useCallback(
    (id: string) => {
      const piece = pieces.find((p) => p.id === id);
      if (!piece) return;
      setCurrentId(id);
      setOpen(true);
      void read(piece);
    },
    [pieces, read],
  );

  const controls = useMemo(
    () => ({
      open: (id: string, from: HTMLElement) => {
        opener.current = from;
        show(id);
      },
      prepare: () => void loadQuickView(),
    }),
    [show],
  );

  const index = pieces.findIndex((p) => p.id === currentId);
  const base = index >= 0 ? pieces[index] : null;
  const detail = base ? details[base.id] : undefined;
  const piece = detail?.state === 'ready' ? detail.piece : base;

  return (
    <QuickViewContext.Provider value={controls}>
      {children}
      {piece && (
        <QuickView
          piece={piece}
          open={open}
          onOpenChange={setOpen}
          sheet
          detail={detail?.state ?? 'loading'}
          onRetry={() => base && void read(base)}
          nav={
            pieces.length > 1
              ? {
                  position: index + 1,
                  total: pieces.length,
                  onStep: (by: number) => {
                    const next = pieces[index + by];
                    if (next) show(next.id);
                  },
                }
              : undefined
          }
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
        />
      )}
    </QuickViewContext.Provider>
  );
}
