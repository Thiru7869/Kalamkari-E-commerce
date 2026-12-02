import Link from 'next/link';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { homeBuyingFaqs } from '@/content/faq';
import { homeBeforeYouBuy } from '@/content/home';
import { RevealOnScroll } from '@/components/motion/reveal-on-scroll';

/**
 * "Before you order": the six questions a first-time buyer has at the point of
 * deciding, answered from `faq.ts` and nowhere else, so this section, /faq and
 * the assistant cannot disagree.
 *
 * Plain on purpose: the heading and the two ways to ask more on the page
 * ground, and beside them one ruled list, single-open, the first open so the
 * section answers something before it is touched. A moving mouse that rests on
 * a question opens it and closes the one before (`openOnHover`, the owner's
 * choice); a tap, click or the keyboard works too. Scrolling never opens one,
 * and leaving the list keeps the last answer open.
 */
export function BeforeYouBuy() {
  const faqs = homeBuyingFaqs();
  const copy = homeBeforeYouBuy;

  return (
    // `data-page-end`: the home page ends here, so the footer's painted edge
    // follows with no empty strip between (globals.css).
    <section className="section-y-sm" aria-labelledby="before-you-buy-heading" data-page-end>
      <div className="container">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
            <h2 id="before-you-buy-heading" className="text-display-sm md:text-display-md">
              {copy.heading}
            </h2>
            <p className="mt-3 max-w-sm text-base leading-relaxed text-muted-foreground">{copy.lead}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              {/* The page ends here, so it ends with a way back into the shop. */}
              <Button asChild>
                <Link href={copy.shop.href}>
                  {copy.shop.label}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={copy.ask.href}>
                  <MessageCircle aria-hidden="true" />
                  {copy.ask.label}
                </Link>
              </Button>
              <Link
                href={copy.all.href}
                className="group/all inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {copy.all.label}
                <ArrowRight
                  className="h-4 w-4 transition-transform motion-safe:group-hover/all:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>

          <RevealOnScroll className="min-w-0" delay={0.08}>
          <Accordion
            type="single"
            collapsible
            openOnHover
            defaultValue={faqs[0]?.id}
            className="min-w-0 border-t border-border"
          >
            {faqs.map((f) => (
              <AccordionItem key={f.id} value={f.id} className="border-b border-border">
                <AccordionTrigger className="min-h-[4rem] gap-4 font-display text-base sm:text-lg">
                  <span>{f.question}</span>
                </AccordionTrigger>
                {/* A slower glide than elsewhere: here it often moves under a passing mouse. */}
                <AccordionContent
                  style={{ transitionDuration: '420ms', transitionTimingFunction: 'cubic-bezier(0.45, 0, 0.15, 1)' }}
                >
                  <div className="max-w-2xl pb-5">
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
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
