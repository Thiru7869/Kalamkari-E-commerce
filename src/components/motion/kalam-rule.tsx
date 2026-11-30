import { cn } from '@/lib/utils';
import { RevealMark } from './reveal-on-scroll';
import { KalamMotif, type MotifName } from './kalam-motif';

/**
 * The rule under a heading: a small madder diamond and a fine hairline after
 * it — the mark a Kalamkari border starts from, kept to a whisper.
 *
 * It replaced a thick tapered brush stroke that read as decoration under
 * every heading. Static on its own. Inside a `RevealMark` (or with the
 * `hero-rule` class) the CSS in `globals.css` draws it left to right with
 * `clip-path`, so the diamond lands first and the line runs out of it.
 */
export function KalamRule({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 64 9"
      className={cn('kalam-stroke h-[9px] w-[64px]', className)}
    >
      <path d="M4.5 0.5 L8.5 4.5 L4.5 8.5 L0.5 4.5 Z" fill="currentColor" />
      <rect x="14" y="4" width="50" height="1" fill="currentColor" opacity="0.4" />
    </svg>
  );
}

/**
 * The ruled band between two home-page sections, in place of a plain border.
 *
 * Two hairlines and a dotted ground between them — the way a Kalamkari panel
 * is divided into registers. It is drawn across from the left as it scrolls
 * into view (`RevealMark` + `.register-rule` in `globals.css`); above the fold,
 * without JavaScript or under reduced motion it is simply there.
 *
 * Purely decorative: `aria-hidden`, and the sections either side keep their
 * own landmarks and headings.
 */
export function RegisterRule({ className, motif }: { className?: string; motif?: MotifName }) {
  if (!motif) {
    return (
      <div aria-hidden="true" className={className}>
        <RevealMark className="register-rule">{null}</RevealMark>
      </div>
    );
  }
  /*
    With a motif: the band is drawn out from the centre to both edges and the
    drawing sits on it, on a disc of the page ground so the band seems to pass
    behind it. Used only where the page turns to a new subject (the work, the
    workshop, the colours), so the drawing marks something rather than
    repeating between every pair of sections.
  */
  return (
    <div aria-hidden="true" className={cn('relative', className)}>
      <RevealMark className="register-rule register-rule-centre">{null}</RevealMark>
      <RevealMark className="absolute inset-x-0 top-1/2 mx-auto flex h-12 w-16 -mt-6 items-center justify-center bg-background text-primary">
        <KalamMotif name={motif} className="h-9 w-9" />
      </RevealMark>
    </div>
  );
}
