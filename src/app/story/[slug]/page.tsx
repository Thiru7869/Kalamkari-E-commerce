import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { TrustRow } from '@/components/story/trust-row';
import { storyHref, storyPages, storyTrust } from '@/content/story-pages';
import { renderInlineMarkdown } from '@/lib/markdown';
import { cn } from '@/lib/utils';

/**
 * One stop on the home page's heritage line. Reached only from there: not in a
 * menu or the sitemap, and not indexed. Anyone given the address can read it.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return storyPages.map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = storyPages.find((p) => p.slug === slug);
  if (!page) return {};
  return { title: page.title, description: page.intro, robots: { index: false, follow: true } };
}

/* The page's own dye, thinned to a ground; the dark theme mixes it into its own. */
const GROUND =
  'bg-[var(--tint)] dark:bg-[color-mix(in_srgb,var(--dye)_14%,hsl(var(--background)))]';

const QUIET_LINK =
  'inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline';

export default async function StoryPageView({ params }: Props) {
  const { slug } = await params;
  const index = storyPages.findIndex((p) => p.slug === slug);
  const page = storyPages[index];
  if (!page) notFound();

  const previous = storyPages[(index + storyPages.length - 1) % storyPages.length];
  const next = storyPages[(index + 1) % storyPages.length];
  const dye = { '--dye': page.dye.hex, '--tint': page.dye.tint } as React.CSSProperties;

  return (
    <article style={dye}>
      <header className={cn('border-b-4 border-[var(--dye)]', GROUND)}>
        <div className="container py-8 md:py-12">
          <Link href="/#heritage-line" className={QUIET_LINK}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Back to the home page
          </Link>
          <p className="eyebrow mt-6 text-foreground">
            The story behind the cloth · {index + 1} of {storyPages.length}
          </p>
          <h1 className="mt-4 max-w-3xl text-display-md md:text-display-lg">{page.title}</h1>
          <p className="mt-4 max-w-2xl text-body-lg">{page.intro}</p>
          <TrustRow items={storyTrust} className="mt-8 border-t border-foreground/10 pt-3" />
        </div>
      </header>

      <div className="container py-6 md:py-10">
        {page.chapters.map((chapter, i) => (
          <section
            key={chapter.heading}
            aria-labelledby={`chapter-${i}`}
            className="grid gap-4 border-b border-border py-8 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:gap-12 md:py-10"
          >
            <h2 id={`chapter-${i}`} className="flex items-start gap-3 font-display text-2xl leading-snug">
              {chapter.swatch && (
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-4 w-4 shrink-0 rounded-full ring-1 ring-foreground/20"
                  style={{ backgroundColor: chapter.swatch }}
                />
              )}
              <span className="min-w-0">{chapter.heading}</span>
            </h2>
            <div className="min-w-0 max-w-2xl space-y-4">
              {chapter.paragraphs.map((paragraph) => (
                <p
                  key={paragraph}
                  className="leading-relaxed text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(paragraph) }}
                />
              ))}
              {chapter.pull && (
                <p className="border-l-2 border-[var(--dye)] pl-5 font-display text-xl leading-snug">
                  {chapter.pull}
                </p>
              )}
              {chapter.link && (
                <Link href={chapter.link.href} className={QUIET_LINK}>
                  {chapter.link.label}
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              )}
            </div>
          </section>
        ))}

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link
            href={page.shop.href}
            className="inline-flex min-h-[2.75rem] items-center gap-2 rounded-btn bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-chay-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {page.shop.label}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
          <Link href={page.full.href} className={QUIET_LINK}>
            {page.full.label}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        {/* No footer on these pages, so what a buyer may want next is here. */}
        <p className="mt-4 flex flex-wrap gap-x-6 text-sm">
          <Link href="/shipping" className={QUIET_LINK}>
            Shipping and returns
          </Link>
          <Link href="/faq" className={QUIET_LINK}>
            Questions
          </Link>
          <Link href="/contact" className={QUIET_LINK}>
            Ask us
          </Link>
        </p>
      </div>

      <nav aria-label="More of the story" className="border-t border-border">
        <div className="container grid gap-2 py-6 sm:grid-cols-2">
          {[
            { label: 'Previous', to: previous, end: false },
            { label: 'Next', to: next, end: true },
          ].map(({ label, to, end }) => (
            <Link
              key={label}
              href={storyHref(to.slug)}
              className={cn(
                'group flex min-w-0 flex-col rounded-sm py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                end && 'sm:items-end sm:text-right',
              )}
            >
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className="font-display text-xl leading-snug group-hover:text-primary">{to.title}</span>
            </Link>
          ))}
        </div>
      </nav>
    </article>
  );
}
