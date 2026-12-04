import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SectionHeader } from '@/components/layout/section-header';
import { makingBook } from '@/content/enhancements';
import { processPhases, totalSteps } from '@/content/process';
import { MakingBookPages } from './making-book-pages';

const page = 'flex size-full flex-col p-[8cqw]';

/**
 * The six phases of the making as a book to leaf through. Every word on a page
 * is from `process.ts`; the full account stays on /process, one link away.
 */
export function MakingBook() {
  const pages = [
    <div key="cover" className={`${page} items-center justify-center bg-chay-800 text-center text-parchment-50`}>
      <span aria-hidden="true" className="h-[3cqw] w-[3cqw] rotate-45 bg-brass-200" />
      <p className="mt-[7cqw] text-balance font-display text-[9cqw] leading-tight">{makingBook.cover}</p>
      <p className="mt-[6cqw] text-[4.2cqw] uppercase tracking-[0.2em] text-brass-200">
        {totalSteps} steps · {processPhases.length} phases
      </p>
      <p className="mt-[14cqw] text-[3.8cqw] opacity-80">{makingBook.turn}</p>
    </div>,
    ...processPhases.map((phase) => (
      <div key={phase.id} className={page}>
        <p className="font-inscription text-[4cqw] tracking-[0.2em] text-chay-700">{phase.numeral}</p>
        <h3 className="mt-[2cqw] font-display text-[7.5cqw] leading-tight">{phase.title}</h3>
        <p className="mt-[3cqw] text-[4.2cqw] italic leading-snug text-kasim-700">{phase.question}</p>
        <ol className="mt-[5cqw] flex flex-col border-t border-brass-400/60">
          {phase.steps.map((step) => (
            <li key={step.n} className="flex gap-[3cqw] border-b border-brass-400/30 py-[2.2cqw] text-[4cqw] leading-snug">
              <span className="w-[6cqw] shrink-0 tabular-nums text-chay-700">{step.n}</span>
              <span>{step.title}</span>
            </li>
          ))}
        </ol>
      </div>
    )),
    <div key="end" className={`${page} items-center justify-center text-center`}>
      <span aria-hidden="true" className="h-[3cqw] w-[3cqw] rotate-45 bg-chay-700" />
      <p className="mt-[7cqw] text-balance font-display text-[6.5cqw] leading-snug">{makingBook.end}</p>
    </div>,
  ];

  return (
    <section className="container section-y" aria-labelledby="making-book">
      <SectionHeader eyebrow={makingBook.eyebrow} title={makingBook.title} lead={makingBook.lead} id="making-book" />
      <div className="mt-9 flex flex-col items-center">
        <MakingBookPages pages={pages} />
        <Link
          href={makingBook.link.href}
          className="mt-4 inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {makingBook.link.label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
