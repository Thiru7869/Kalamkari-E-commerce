import Link from 'next/link';
import { ArrowRight, Check, MessageCircle } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { homeBuyingFaqs } from '@/content/faq';
import { homeBeforeYouBuy } from '@/content/home';

/**
 * "Before you buy": the six questions a first-time buyer has at the point of
 * deciding, answered from `faq.ts` and nowhere else, so this section, /faq and
 * the assistant cannot disagree. It sits after the family and before the
 * craft: the reader has seen the pieces and met the people who made them, and
 * the answers read as theirs.
 *
 * Left, a rounded card that says why the questions are worth asking (one of
 * one, so a return is a real loss) and where the rest are; right, the
 * questions as a single-open disclosure list, the first open so the section
 * answers something before it is touched. With a mouse, resting on a question
 * opens it and closes the one before (`openOnHover`); only real pointer movement
 * does it, so the list shifting under a still cursor never chains.
 */
export function BeforeYouBuy() {
  const faqs = homeBuyingFaqs();
  const copy = homeBeforeYouBuy;

  return (
    <section className="section-y-sm" aria-labelledby="before-you-buy-heading">
      <div className="container">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
          {/* ---- Why ask, and where the rest are --------------------------- */}
          <div className="relative isolate flex flex-col justify-between overflow-hidden rounded-[1.75rem] lg:sticky lg:top-28 lg:self-start bg-indigo-950 bg-[radial-gradient(110%_80%_at_0%_0%,theme(colors.indigo.800)_0%,theme(colors.indigo.900)_45%,theme(colors.indigo.950)_100%)] p-7 text-cotton-50 sm:p-9 lg:p-10">
            {/* A pot's rings seen from above: decoration only. Drawn from the
                card's corner and faded out inside it, so nothing bleeds past the
                card's edge for its `overflow-hidden` to hide. */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 right-0 -z-10 h-48 w-48 bg-[repeating-radial-gradient(circle_at_100%_100%,rgb(255_255_255/0.08)_0_1px,transparent_1px_14px)] [mask-image:radial-gradient(circle_at_100%_100%,black_35%,transparent_72%)]"
            />
            <div>
              <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-myrobalan-300">
                <span aria-hidden="true" className="h-px w-8 bg-myrobalan-300" />
                {copy.eyebrow}
              </p>
              <h2 id="before-you-buy-heading" className="mt-4 font-display text-display-sm leading-tight">
                {copy.heading}
              </h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-cotton-100">{copy.lead}</p>
              <ul className="mt-7 grid gap-3 border-t border-cotton-50/15 pt-6">
                {copy.facts.map((fact) => (
                  <li key={fact} className="flex items-start gap-3 text-sm leading-snug text-cotton-50">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-myrobalan-300 text-kasim-900">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    </span>
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-cotton-50/15 pt-6">
              <Link
                href={copy.ask.href}
                className="group/ask inline-flex min-h-[2.75rem] items-center gap-2 rounded-btn bg-cotton-50 px-5 text-sm font-semibold text-indigo-950 transition-colors hover:bg-cotton-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50 focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-950"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {copy.ask.label}
              </Link>
              <Link
                href={copy.all.href}
                className="group/all inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-full px-3 text-sm font-medium text-cotton-50 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50"
              >
                {copy.all.label}
                <ArrowRight
                  className="h-4 w-4 transition-transform motion-safe:group-hover/all:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>

          {/* ---- The questions ---------------------------------------------- */}
          <Accordion type="single" collapsible openOnHover defaultValue={faqs[0]?.id} className="flex flex-col gap-2.5">
            {faqs.map((f, i) => (
              <AccordionItem
                key={f.id}
                value={f.id}
                className="rounded-2xl border border-border bg-card px-5 transition-colors data-[state=open]:border-foreground/25 data-[state=open]:bg-cotton-100 dark:data-[state=open]:bg-card sm:px-6"
              >
                <AccordionTrigger className="min-h-[3.5rem] gap-4 font-display text-base sm:text-lg">
                  <span className="flex items-baseline gap-4">
                    <span aria-hidden="true" className="tabular w-5 shrink-0 font-sans text-xs text-muted-foreground">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {f.question}
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="pb-5 pl-9 pr-2">
                    <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{f.answer}</p>
                    {f.link && (
                      <Link
                        href={f.link.href}
                        className="mt-3 inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:fine)]:min-h-[2rem]"
                      >
                        {f.link.label}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
