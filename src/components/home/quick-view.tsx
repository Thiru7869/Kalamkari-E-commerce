'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, PackageCheck, RotateCcw, Star, Truck, X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { QuickAdd } from '@/components/shop/quick-add';
import { site } from '@/content/site';
import { cn, formatPrice } from '@/lib/utils';
import type { ShowcasePiece } from './shelf-showcase';

/**
 * Quick view: a piece's photographs and the facts a buyer asks first, in a
 * window over the shelf, so a visitor can look at several without losing
 * their place. "View full details" goes to the product page, which carries
 * the rest — the whole description, care, reviews and similar pieces.
 *
 * Only what the records hold is printed: the fabric, the dyes (`naturalDyes`),
 * motifs, size, painter and days only where set; the delivery and returns
 * lines read `site.shipping`, the same source as /shipping.
 *
 * Radix gives the window its focus trap, Escape and the return of focus to the
 * button that opened it. The photographs change with the arrows, the
 * thumbnails or the keyboard's left and right keys.
 */
export function QuickView({
  piece,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  piece: ShowcasePiece | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        side="center"
        // Its own close, on a disc: on a phone it sits over the photograph.
        hideClose
        onCloseAutoFocus={onCloseAutoFocus}
        // Centred with auto margins, not a translate: the zoom-in animation
        // owns `transform` (see CLAUDE.md, "Transform is one property").
        className="inset-x-0 left-0 top-[3vh] mx-auto max-h-[94vh] w-[calc(100%-1.5rem)] max-w-[72rem] translate-x-0 translate-y-0 overflow-y-auto rounded-lg p-0 shadow-[0_40px_100px_-30px_rgb(0_0_0/0.6)] md:top-[5vh] md:h-[min(90vh,48rem)] md:max-h-none md:overflow-hidden"
      >
        {piece && <Body key={piece.id} piece={piece} />}
        <DialogClose className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:bg-background/90 max-md:text-foreground max-md:shadow-sm md:right-4 md:top-4 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <X className="h-5 w-5" aria-hidden="true" />
          <span className="sr-only">Close quick view</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function Body({ piece }: { piece: ShowcasePiece }) {
  const [shown, setShown] = useState(0);
  const images = piece.images.length > 0 ? piece.images : [piece.image];
  const go = (i: number) => setShown((i + images.length) % images.length);
  const reduced = piece.compareAtPrice != null && piece.compareAtPrice > piece.price;

  const facts = [
    piece.category && { term: 'Type', value: piece.category },
    piece.fabric && { term: 'Cloth', value: piece.fabric },
    piece.dyes.length > 0 && { term: 'Natural dyes', value: piece.dyes.join(', ') },
    piece.motifs.length > 0 && { term: 'Motifs', value: piece.motifs.join(', ') },
    piece.dimensions && { term: 'Size', value: piece.dimensions },
    (piece.craftDays ?? 0) > 0 && { term: 'Hand-work', value: `${piece.craftDays} days` },
  ].filter(Boolean) as { term: string; value: string }[];

  return (
    <div className="grid md:h-full md:grid-cols-[auto_minmax(0,1fr)]">
      {/* ---- Photographs: one square, four small squares under it --------------- */}
      <div
        className="bg-cotton-100 p-3 dark:bg-card sm:p-5 md:flex md:h-full md:min-h-0 md:items-center md:justify-center md:p-6"
        role="group"
        aria-roledescription="gallery"
        aria-label={`Photographs of ${piece.name}`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(shown + 1);
          else if (e.key === 'ArrowLeft') go(shown - 1);
        }}
      >
        {/*
          The side of the square comes from the window's height, so the square
          and the row of four under it always fit: side + a quarter of it for
          the row + the padding = the window's height.
        */}
        <div
          className="mx-auto w-full md:w-[var(--qv-side)]"
          style={{ ['--qv-side' as string]: 'min(34rem, calc(min(90vh, 48rem) * 0.8 - 3rem))' }}
        >
          <div className="group/gallery relative aspect-square overflow-hidden rounded-md bg-muted">
            {images.map((src, i) => (
              <Image
                key={src + i}
                src={src}
                alt={i === shown ? `${piece.name}, photograph ${i + 1} of ${images.length}` : ''}
                fill
                sizes="(min-width: 768px) 34rem, 100vw"
                className={cn(
                  'object-cover transition-opacity duration-500 motion-reduce:transition-none',
                  i === shown ? 'opacity-100' : 'opacity-0',
                )}
              />
            ))}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => go(shown - 1)}
                  className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-background/85 text-foreground transition-[opacity,background-color] hover:bg-background focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/gallery:opacity-100 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Previous photograph</span>
                </button>
                <button
                  type="button"
                  onClick={() => go(shown + 1)}
                  className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-background/85 text-foreground transition-[opacity,background-color] hover:bg-background focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/gallery:opacity-100 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Next photograph</span>
                </button>
                <p className="tabular absolute bottom-3 left-3 rounded-full bg-kasim-950/65 px-2.5 py-0.5 text-xs text-cotton-50">
                  {shown + 1} / {images.length}
                </p>
              </>
            )}
          </div>

          {images.length > 1 && (
            <ul className="mt-3 grid grid-cols-4 gap-3" aria-label="Choose a photograph">
              {images.map((src, i) => (
                <li key={src + i}>
                  <button
                    type="button"
                    onClick={() => setShown(i)}
                    aria-current={i === shown ? 'true' : undefined}
                    className={cn(
                      'relative block aspect-square w-full overflow-hidden rounded-md bg-muted ring-offset-2 ring-offset-cotton-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:ring-offset-card',
                      i === shown ? 'ring-2 ring-foreground' : 'opacity-60 hover:opacity-100',
                    )}
                  >
                    <Image src={src} alt="" fill sizes="8rem" className="object-cover" />
                    <span className="sr-only">Photograph {i + 1}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ---- The facts ----------------------------------------------------- */}
      <div className="flex min-w-0 flex-col md:h-full md:min-h-0">
        <div className="flex-1 p-5 sm:p-7 md:overflow-y-auto md:px-8 md:pt-8" data-lenis-prevent>
        <div className="flex min-h-[1.75rem] flex-wrap items-center gap-2 pr-12">
          {piece.stock === 1 && (
            <span className="rounded-sm bg-primary/10 px-2 py-0.5 font-inscription text-xs uppercase tracking-[0.12em] text-primary">
              One of one
            </span>
          )}
          {reduced && (
            <span className="rounded-sm bg-chay-100 px-2 py-0.5 font-inscription text-xs uppercase tracking-[0.12em] text-chay-800 dark:bg-chay-900 dark:text-chay-100">
              Reduced
            </span>
          )}
        </div>

        <DialogTitle className="mt-3 font-display text-2xl leading-tight sm:text-3xl">{piece.name}</DialogTitle>
        {piece.artisan && (
          <p className="mt-1.5 text-sm text-muted-foreground">
            Painted by <span className="font-medium text-foreground">{piece.artisan}</span>
          </p>
        )}
        {piece.rating && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Star className="h-4 w-4 fill-current text-amber-600" aria-hidden="true" />
            <span className="tabular">{piece.rating.average.toFixed(1)}</span>
            <span>
              ({piece.rating.count} {piece.rating.count === 1 ? 'review' : 'reviews'})
            </span>
          </p>
        )}

        <p className="tabular mt-4 text-[1.75rem] font-semibold leading-none">
          {formatPrice(piece.price)}
          {reduced && (
            <s className="ml-2 text-base font-normal text-muted-foreground">
              <span className="sr-only">was </span>
              {formatPrice(piece.compareAtPrice!)}
            </s>
          )}
        </p>

        {(piece.summary || piece.description) && (
          <DialogDescription className="mt-3 line-clamp-4 text-sm leading-relaxed text-muted-foreground">
            {piece.description || piece.summary}
          </DialogDescription>
        )}

        {facts.length > 0 && (
          <section className="mt-6" aria-labelledby="qv-facts">
            <h3 id="qv-facts" className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              About this piece
            </h3>
            <dl className="mt-3 divide-y divide-border rounded-md border border-border text-sm">
              {facts.map((f) => (
                <div key={f.term} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 px-4 py-2.5">
                  <dt className="text-muted-foreground">{f.term}</dt>
                  <dd className="min-w-0 font-medium leading-snug">{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <ul className="mt-5 grid gap-2.5 rounded-md bg-cotton-100 p-4 text-sm text-muted-foreground dark:bg-card">
          <li className="flex items-start gap-2.5">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            {piece.price >= site.shipping.freeAbove
              ? 'Free shipping in India'
              : `Free shipping in India above ${formatPrice(site.shipping.freeAbove)}`}
            {' · '}
            {site.shipping.domesticDays} from dispatch
          </li>
          <li className="flex items-start gap-2.5">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            Returns opened within {site.shipping.returnWindowDays} days of delivery
          </li>
          <li className="flex items-start gap-2.5">
            <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            {site.shipping.note}
          </li>
        </ul>

        </div>

        {/* Pinned to the foot of the window while the facts scroll. */}
        <div className="sticky bottom-0 flex gap-3 border-t border-border bg-background px-5 py-3 sm:px-7 md:px-8 md:py-4">
          <QuickAdd productId={piece.id} productName={piece.name} wide className="flex-1 justify-center" />
          <Link
            href={`/product/${piece.slug}`}
            className="group/link inline-flex h-11 items-center justify-center gap-2 rounded-sm border border-foreground px-5 text-sm font-semibold transition-colors hover:bg-foreground hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 flex-1"
          >
            <span className="max-sm:hidden">View full details</span>
            <span className="sm:hidden">Details</span>
            <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
