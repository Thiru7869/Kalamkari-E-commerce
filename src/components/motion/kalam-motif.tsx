import { cn } from '@/lib/utils';
import { RevealMark } from './reveal-on-scroll';

/**
 * The home page's line drawings: a bud, a creeper and a flower.
 *
 * These are new drawings made for this site, in outline the way a kalam lays
 * the black before any colour goes in. They are not copies of a traditional
 * motif and nothing on the site should describe them as one, or give them a
 * meaning — they are a signature, used sparingly:
 *
 * - `bud`    — between sections, where the page turns to a new subject.
 * - `flower` — beside the family and the colour pots.
 * - `creeper`— the footer's signature line.
 *
 * Each path carries `pathLength="1"`, so CSS can draw it with one dash
 * (`.motif-draw` in globals.css) without measuring anything. Inside a
 * `RevealMark` the strokes are drawn in, one after another, as the drawing
 * scrolls into view; above the fold, without JavaScript or under reduced
 * motion the drawing is simply there. Always decorative and `aria-hidden`.
 */
export type MotifName = 'bud' | 'flower' | 'creeper';

/** Eight petals round a seed, computed so every petal is the same shape. */
function flowerPaths() {
  const c = 24;
  const petals = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const p = (r: number, t: number) =>
      `${(c + r * Math.cos(a + t)).toFixed(2)} ${(c + r * Math.sin(a + t)).toFixed(2)}`;
    return `M${p(7.5, 0)} Q${p(15, 0.42)} ${p(20.5, 0)} Q${p(15, -0.42)} ${p(7.5, 0)}`;
  });
  return petals;
}

const DRAWINGS: Record<MotifName, { viewBox: string; paths: string[]; dots?: [number, number, number][] }> = {
  bud: {
    viewBox: '0 0 48 48',
    paths: [
      'M24 5 C30.5 13 31.5 23 24 33 C16.5 23 17.5 13 24 5 Z',
      'M24 33 C16 31.5 9.5 25 8 16.5 C15 18.5 20.5 23.5 24 33',
      'M24 33 C32 31.5 38.5 25 40 16.5 C33 18.5 27.5 23.5 24 33',
      'M24 33 V43',
      'M13 39.5 C18.5 36 29.5 36 35 39.5',
    ],
  },
  flower: {
    viewBox: '0 0 48 48',
    paths: flowerPaths(),
    dots: [[24, 24, 3.2]],
  },
  creeper: {
    viewBox: '0 0 240 24',
    paths: [
      'M2 12 C22 2 38 22 60 12 S98 2 120 12 S158 22 180 12 S218 2 238 12',
      'M31 9.5 C33 3.5 40 2.5 43 4.5 C41 8.5 35 10.5 31 9.5 Z',
      'M91 14.5 C93 20.5 100 21.5 103 19.5 C101 15.5 95 13.5 91 14.5 Z',
      'M151 9.5 C153 3.5 160 2.5 163 4.5 C161 8.5 155 10.5 151 9.5 Z',
      'M211 14.5 C213 20.5 220 21.5 223 19.5 C221 15.5 215 13.5 211 14.5 Z',
    ],
    dots: [
      [60, 12, 1.6],
      [120, 12, 2.2],
      [180, 12, 1.6],
    ],
  },
};

export function KalamMotif({
  name,
  className,
  strokeWidth = 1.25,
}: {
  name: MotifName;
  className?: string;
  strokeWidth?: number;
}) {
  const d = DRAWINGS[name];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={d.viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('motif-draw block', className)}
    >
      {d.paths.map((path, i) => (
        <path key={i} d={path} pathLength={1} style={{ '--stroke-i': i } as React.CSSProperties} />
      ))}
      {d.dots?.map(([cx, cy, r], i) => (
        <circle
          key={`dot-${i}`}
          cx={cx}
          cy={cy}
          r={r}
          fill="currentColor"
          stroke="none"
          className="motif-dot"
          style={{ '--stroke-i': d.paths.length + i } as React.CSSProperties}
        />
      ))}
    </svg>
  );
}

/** A drawing that draws itself in when it scrolls into view. */
export function RevealMotif({
  name,
  className,
  svgClassName,
}: {
  name: MotifName;
  className?: string;
  svgClassName?: string;
}) {
  return (
    <RevealMark className={className}>
      <KalamMotif name={name} className={svgClassName} />
    </RevealMark>
  );
}
