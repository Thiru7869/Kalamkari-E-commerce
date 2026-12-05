import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { processPhases, totalSteps } from '@/content/process';
import { homeCraftBand } from '@/content/home';
import { RevealMark, RevealOnScroll } from '@/components/motion/reveal-on-scroll';

/**
 * The craft, in one band: the home page's tenth.
 *
 * A film beside the six stages in order, each with its step count and the
 * question it answers, read from `processPhases`, and
 * the total from `totalSteps` — nothing typed twice. It ends on the shop,
 * as every page about the craft does; everything longer lives on /process and
 * /heritage.
 *
 * The film is a plain `<video>` with the browser's controls. The frame is 4:5,
 * much wider than the 9:16 file, so `object-cover` trims some of the top
 * and bottom. It never plays by itself (only the hero moves on this page).
 */
export function CraftBand() {
  return (
    <section aria-labelledby="craft-band-heading">
      <div className="container py-10 md:py-14">
        <div className="grid gap-8 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] md:items-center md:gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-14">
          <RevealOnScroll className="min-w-0">
          {/* The wrapper holds the shape and the video sits out of flow: a
              video's own width would otherwise stretch the grid on a phone. */}
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[22rem] overflow-hidden rounded-xl bg-muted md:max-w-[19rem] lg:max-w-[22rem]">
            <video
              // `#t=0.1` shows a frame before play, without a separate poster.
              src={`${homeCraftBand.video}#t=0.1`}
              aria-label={homeCraftBand.videoLabel}
              controls
              playsInline
              preload="metadata"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
          </RevealOnScroll>

          <RevealMark className="min-w-0">
            <h2 id="craft-band-heading" className="text-display-sm md:text-display-md">
              {homeCraftBand.heading}
            </h2>
            <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">
              {homeCraftBand.lead(totalSteps)}
            </p>

            <ol aria-label="The six stages" className="mt-7 grid gap-x-8 sm:grid-cols-2">
              {processPhases.map((phase, i) => (
                <li
                  key={phase.id}
                  style={{ '--i': i } as React.CSSProperties}
                  className="reveal-item flex min-w-0 items-baseline gap-4 border-t border-border py-3.5">
                  <span className="w-6 shrink-0 font-inscription text-sm text-primary">
                    <span className="sr-only">Stage </span>
                    {phase.numeral}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-display text-lg leading-snug">{phase.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {homeCraftBand.stageSteps(phase.steps.length)}
                      </span>
                    </span>
                    <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                      {phase.question}
                    </span>
                  </span>
                </li>
              ))}
            </ol>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                href={homeCraftBand.shop.href}
                className="group/link inline-flex min-h-[2.75rem] items-center gap-2 rounded-btn bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-chay-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {homeCraftBand.shop.label}
                <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5" aria-hidden="true" />
              </Link>
              {homeCraftBand.links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {l.label}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </RevealMark>
        </div>
      </div>
    </section>
  );
}
