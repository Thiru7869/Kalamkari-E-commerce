'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { toggleWishlist } from '@/app/actions/cart';
import { quickSave } from '@/content/enhancements';
import { toast } from '@/lib/toast';

const SaveButton = dynamic(() => import('@/components/kokonutui/save-button'), {
  ssr: false,
  loading: () => <div className="h-11 w-28" />,
});

/**
 * Save to the wishlist from the quick view: the same action as the heart on a
 * card. `saved` arrives with a listing's read of the piece; where the caller
 * has no such read (the home shelf) it is asked for here.
 */
export function QuickSave({ productId, slug, saved }: { productId: string; slug: string; saved?: boolean }) {
  const [read, setRead] = useState<boolean | undefined>(saved);
  const [note, setNote] = useState<'saved' | 'removed' | null>(null);
  const [pending, startTransition] = useTransition();
  const touched = useRef(false);

  useEffect(() => {
    if (saved !== undefined) {
      if (!touched.current) setRead(saved);
      return;
    }
    const abort = new AbortController();
    fetch(`/api/quick-view/${encodeURIComponent(slug)}`, { signal: abort.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ saved?: boolean }>) : null))
      .then((piece) => {
        if (!touched.current) setRead(Boolean(piece?.saved));
      })
      .catch(() => {});
    return () => abort.abort();
  }, [saved, slug]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(timer);
  }, [note]);

  const toggle = () => {
    const before = Boolean(read);
    touched.current = true;
    setRead(!before);
    setNote(null);
    startTransition(async () => {
      const result = await toggleWishlist(productId);
      if (!result.ok) {
        setRead(before);
        toast.error(result.error);
        return;
      }
      setRead(Boolean(result.wishlisted));
      setNote(result.wishlisted ? 'saved' : 'removed');
    });
  };

  return (
    <SaveButton
      saved={Boolean(read)}
      onToggle={toggle}
      note={note}
      labels={quickSave}
      viewHref="/wishlist"
      disabled={pending || read === undefined}
    />
  );
}
