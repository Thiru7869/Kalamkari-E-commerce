import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { KalamBorder, KalamFrame } from '@/components/motion/kalam-border';
import { processPhases, totalSteps } from '@/content/process';
import { homeCraftBand } from '@/content/home';

/**
 * The craft, in one band: the home page's tenth.
 *
 * Six stages in order, each with the plain question it answers, read from
 * `processPhases`, and the step count from `totalSteps` — nothing typed twice.
 * It ends on the shop, as every page about the craft does. Everything longer lives on /process and
 * /heritage, one link away. Between two painted borders, so it reads as the
 * edge of the cloth rather than another section to get through.
 */
export function CraftBand() {
  return (
    // `data-page-end`: the home page ends on this band, so the footer's painted
    // edge closes it (globals.css) instead of a second border after an empty strip.
    <section aria-labelledby="craft-band-heading" data-page-end className="bg-cotton-100 dark:bg-card">
      <KalamBorder />
      <div className="container py-10 md:py-12">
        <div className="grid gap-7 md:grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)] md:items-center lg:grid-cols-[minmax(0,0.6fr)_minmax(0,0.75fr)_minmax(0,1.1fr)] lg:items-stretch lg:gap-10 xl:gap-12">
          <KalamFrame className="overflow-hidden rounded-sm bg-muted md:row-span-2 lg:row-span-1">
            <div className="relative aspect-[16/10] sm:aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[17rem]">
              <Image
                src={homeCraftBand.image}
                alt={homeCraftBand.imageAlt}
                fill
                sizes="(min-width: 1024px) 26vw, (min-width: 768px) 35vw, 100vw"
                className="object-cover"
              />
            </div>
          </KalamFrame>
          <div className="flex min-w-0 flex-col justify-center">
            <p className="eyebrow">{homeCraftBand.eyebrow}</p>
            <h2 id="craft-band-heading" className="mt-3 text-display-sm">
              {homeCraftBand.heading}
            </h2>
            <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">
              {homeCraftBand.lead(totalSteps)}
            </p>
            <Link
              href={homeCraftBand.shop.href}
              className="group/link mt-5 inline-flex min-h-[2.75rem] items-center gap-2 self-start rounded-sm bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-chay-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {homeCraftBand.shop.label}
              <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover/link:translate-x-0.5" aria-hidden="true" />
            </Link>
            <p className="mt-2 flex flex-wrap gap-x-6">
              {homeCraftBand.links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="group/link inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {l.label}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ))}
            </p>
          </div>
          <ol aria-label="The six stages" className="grid min-w-0 grid-cols-2 content-center gap-x-5 gap-y-5 sm:grid-cols-3">
            {processPhases.map((phase) => (
              <li key={phase.id} className="min-w-0 border-t border-primary/30 pt-3">
                <span className="font-inscription text-sm text-primary">
                  <span className="sr-only">Stage </span>
                  {phase.numeral}
                </span>
                <span className="mt-1 block font-display text-lg leading-snug">{phase.title}</span>
                <span className="mt-1 block text-sm leading-snug text-muted-foreground max-sm:sr-only">{phase.question}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
