import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** An irregular splash, drawn for the site on a 380 × 400 box and stretched to the text. */
const BLOT =
  'M196 12c44-2 66 30 101 46 40 19 72 40 66 86-4 34 14 62 4 100-11 43-52 48-80 78-30 33-58 70-107 66-42-3-60-34-97-49-42-17-68-44-62-88 4-33-18-66-2-103 16-38 52-39 78-67 28-30 55-67 99-69Z';

/**
 * The quick view of one stop on the heritage line: a drop of the stop's dye that
 * spreads open (the owner's choice, 2026-12-04).
 *
 * The fill is the dye deepened towards a dark brown, in both themes, so the
 * cream text reads on the palest pot as well as the darkest.
 */
export function DyeDropPeek({
  chapter,
  title,
  intro,
  href,
  dye,
}: {
  /** 1-based position on the line. */
  chapter: number;
  title: string;
  intro: string;
  href: string;
  dye: string;
}) {
  const fill = `color-mix(in srgb, ${dye} 50%, #1c1008)`;

  return (
    <div className="relative text-center text-parchment-50 drop-shadow-[0_20px_22px_rgba(40,22,6,0.4)]">
      <svg
        aria-hidden="true"
        viewBox="0 0 380 400"
        preserveAspectRatio="none"
        className="dye-blot absolute inset-0 h-full w-full overflow-visible"
        style={{ fill }}
      >
        <path d={BLOT} />
        <g className="dye-speck">
          <circle cx="356" cy="62" r="10" />
          <circle cx="336" cy="34" r="4" />
          <circle cx="30" cy="338" r="8" />
          <circle cx="54" cy="372" r="3.5" />
        </g>
      </svg>
      <div className="dye-text relative px-16 pb-12 pt-14">
        <p className="text-[0.8125rem] uppercase tracking-[0.3em]">Chapter {ROMAN[chapter - 1] ?? chapter}</p>
        <p className="mt-1.5 text-balance font-display text-[1.75rem] font-semibold leading-tight">{title}</p>
        <p className="mt-2 text-balance text-base leading-relaxed">{intro}</p>
        <Link
          href={href}
          className="group/read mt-3 inline-flex min-h-[2.75rem] items-center gap-2 rounded-btn bg-parchment-50 px-7 text-base font-semibold text-parchment-900 transition-colors hover:bg-brass-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-parchment-50"
        >
          Read more<span className="sr-only"> about {title}</span>
          <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform motion-safe:group-hover/read:translate-x-1" />
        </Link>
      </div>
    </div>
  );
}
