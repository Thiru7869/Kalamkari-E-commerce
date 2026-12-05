import { cn } from '@/lib/utils';

/**
 * One repeat of the creeper, as a mask: only its alpha is used, and the colour
 * comes from `currentColor` underneath.
 */
const CREEPER = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='120' height='22' viewBox='0 0 120 22'>" +
    "<path d='M0 11 C10 3 19 19 30 11 S49 3 60 11 S79 19 90 11 S109 3 120 11' fill='none' stroke='#000' stroke-width='1' stroke-linecap='round' opacity='.75'/>" +
    "<path d='M15 8.6 C16 3.6 21 2.6 23 4.2 C21.6 7.6 18 9.3 15 8.6 Z' opacity='.5'/>" +
    "<path d='M75 13.4 C76 18.4 81 19.4 83 17.8 C81.6 14.4 78 12.7 75 13.4 Z' opacity='.5'/>" +
    "<circle cx='45' cy='11' r='1.4'/><circle cx='105' cy='11' r='1.4'/>" +
    '</svg>',
)}")`;

/* In rem, so the repeat grows with the root size on large displays. */
const CREEPER_MASK: React.CSSProperties = {
  maskImage: CREEPER,
  WebkitMaskImage: CREEPER,
  maskSize: '7.5rem 1.375rem',
  WebkitMaskSize: '7.5rem 1.375rem',
  maskRepeat: 'repeat-x',
  WebkitMaskRepeat: 'repeat-x',
};

/**
 * A painted border: the creeper from `kalam-motif.tsx` repeated along a band,
 * between two hairlines, the way a Kalamkari cloth is edged before its field.
 *
 * It is a new drawing made for this site, not a traditional border, and must
 * never be described as one. Purely decorative (`aria-hidden`). Drawn as one
 * repeating inline mask, so it costs no image request, stretches to any width
 * without a seam and stays sharp at any size.
 */
export function KalamBorder({
  className,
  tone = 'primary',
}: {
  className?: string;
  /** `primary` is madder; `ink` is kasim black, for use on a dye ground. */
  tone?: 'primary' | 'ink';
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none',
        tone === 'primary' ? 'text-primary' : 'text-foreground',
        className,
      )}
    >
      <div className="relative h-[1.375rem] w-full">
        <span className="absolute inset-x-0 top-0 h-[0.046875rem] bg-current opacity-45" />
        <span className="absolute inset-0 bg-current" style={CREEPER_MASK} />
        <span className="absolute inset-x-0 bottom-0 h-[0.046875rem] bg-current opacity-45" />
      </div>
    </div>
  );
}

const CORNERS = [
  'left-0 top-0 -translate-x-1/2 -translate-y-1/2',
  'right-0 top-0 translate-x-1/2 -translate-y-1/2',
  'bottom-0 left-0 -translate-x-1/2 translate-y-1/2',
  'bottom-0 right-0 translate-x-1/2 translate-y-1/2',
] as const;

/**
 * The frame round a picture: a fine double rule with a madder diamond at each
 * corner, as a painted panel is ruled before it is drawn. Wrap the picture in
 * it; the frame sits on top and never takes a click.
 */
export function KalamFrame({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('relative', className)}>
      {children}
      <KalamFrameLines />
    </div>
  );
}

/** The frame's lines alone, for a box that is already `relative` (a card's plate). */
export function KalamFrameLines() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-2 z-[1] border border-cotton-50/70 sm:inset-2.5">
      <div className="absolute -inset-[5px] border border-cotton-50/35" />
      {CORNERS.map((pos) => (
        <span key={pos} className={cn('absolute h-2 w-2 rotate-45 bg-primary', pos)} />
      ))}
    </div>
  );
}
