import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { RevealOnScroll } from '@/components/motion/reveal-on-scroll';
import { KalamRule } from '@/components/motion/kalam-rule';
import { FamilyFrame } from '@/components/family/family-frame';
import { ProductCard } from '@/components/shop/product-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  family,
  familyClothDetail,
  familyGeneration,
  familyGivenName,
  familyHref,
  familyMemberById,
  familyPhoto,
  familyWorkshopNote,
} from '@/content/family';
import { site } from '@/content/site';
import { getArtisanProducts } from '@/lib/queries';
import { getWishlistIds } from '@/lib/cart';
import { cn } from '@/lib/utils';

/**
 * One family member's own page: /our-story/<id>.
 *
 * Every line on it is read from `src/content/family.ts` or the catalogue. The
 * page adds headings and nothing else — no biography, dates or anecdotes that
 * the file does not hold. Sections that have nothing to say are left out
 * rather than padded, so the count varies with what is on record:
 *
 *   1. Introduction — portrait, generation, name, role and their one line.
 *   2. Their story — every paragraph of `body`.
 *   3. In the workshop — the `more` notes, their own work set first.
 *   4. On the record — honours and quote, only where `family.ts` has them.
 *   5. Their work — pieces credited to them by name (`Product.artisan`).
 *   6. The rest of the family — the other four, each linking to their page.
 *
 * Headings use the given name rather than a pronoun.
 */

type Params = Promise<{ member: string }>;

export const revalidate = 300;

export function generateStaticParams() {
  return family.map((m) => ({ member: m.id }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { member: id } = await params;
  const member = familyMemberById(id);
  if (!member) return {};
  return {
    title: `${member.name}, ${member.role}`,
    description: member.short,
    alternates: { canonical: familyHref(member) },
  };
}

/** A section heading in the page's one voice: eyebrow, title, kalam stroke. */
function Heading({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-display-md">
        {title}
      </h2>
      <KalamRule className="mt-4" />
    </div>
  );
}

export default async function FamilyMemberPage({ params }: { params: Params }) {
  const { member: id } = await params;
  const member = familyMemberById(id);
  if (!member) notFound();

  const index = family.indexOf(member);
  const given = familyGivenName(member);
  const generation = familyGeneration(member);
  const photo = familyPhoto(member);
  const ownWork = familyWorkshopNote(member);
  const otherNotes = (member.more ?? []).filter((note) => note !== ownWork);
  const others = family.filter((m) => m.id !== member.id);
  const onRecord = Boolean(member.quote || member.honours?.length);

  const [work, wishlistIds] = await Promise.all([
    getArtisanProducts(member.name, 4),
    getWishlistIds(),
  ]);

  const [lead, ...rest] = member.body;

  return (
    <>
      {/* ---- 1 · Introduction -------------------------------------------------- */}
      <header className="container pt-6 md:pt-8">
        <Breadcrumbs trail={[{ label: 'Our story', href: '/our-story' }, { label: member.name }]} />
        <div className="grid overflow-hidden rounded-sm border border-border bg-cotton-100 dark:bg-card md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[30rem]">
            <FamilyFrame
              photo={photo}
              cloth={familyClothDetail}
              wash={member.accent.wash}
              index={index}
              large
              priority
              label={`${member.name} at work in the family workshop in ${site.location.town}`}
              sizes="(min-width: 768px) 44vw, 100vw"
            />
          </div>

          <div className="flex flex-col justify-center p-6 sm:p-9 lg:p-12">
            <p className="eyebrow text-primary">
              {generation} · {site.location.town}
            </p>
            <h1 className="mt-3 text-display-lg">{member.name}</h1>
            <p className={cn('mt-2 text-sm font-medium uppercase tracking-[0.12em]', member.accent.text)}>
              {member.role}
            </p>
            <KalamRule className="mt-5" />
            <p className="mt-5 max-w-xl text-body-lg text-muted-foreground">{member.short}</p>

            {member.honours && member.honours.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2">
                {member.honours.map((h) => (
                  <li key={h}>
                    <Badge variant="gold">{h}</Badge>
                  </li>
                ))}
              </ul>
            )}

            {/* In-page contents: where the rest of the page goes. */}
            <nav aria-label={`On ${given}'s page`} className="mt-7 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {[
                ['story', 'Story'],
                ['workshop', 'In the workshop'],
                ...(onRecord ? [['record', 'On the record']] : []),
                ['work', 'Work'],
                ['family', 'The family'],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={`#${href}`}
                  className="inline-flex min-h-[2.75rem] items-center font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
        </div>
      </header>

      {/* ---- 2 · Their story --------------------------------------------------- */}
      <section id="story" className="container section-y scroll-mt-28" aria-labelledby="story-heading">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-16">
          <RevealOnScroll>
            <Heading id="story-heading" eyebrow="Their story" title={`${given}, in the household`} />
          </RevealOnScroll>
          <RevealOnScroll delay={0.06} className="max-w-3xl">
            <p className="font-display text-xl leading-relaxed md:text-2xl md:leading-relaxed">{lead}</p>
            {rest.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="mt-6 text-body-lg leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </RevealOnScroll>
        </div>
      </section>

      {/* ---- 3 · In the workshop ----------------------------------------------- */}
      {(ownWork || otherNotes.length > 0) && (
        <section
          id="workshop"
          className="scroll-mt-28 border-y border-border bg-cotton-100 section-y dark:bg-card"
          aria-labelledby="workshop-heading"
        >
          <div className="container grid gap-8 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-16">
            <RevealOnScroll>
              <Heading id="workshop-heading" eyebrow="In the workshop" title="The work itself" />
            </RevealOnScroll>
            <div className="grid max-w-3xl gap-5">
              {ownWork && (
                <RevealOnScroll delay={0.06}>
                  <figure className="relative overflow-hidden rounded-sm border border-border bg-background p-6 sm:p-8">
                    <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-1', member.accent.bg)} />
                    <p className="font-display text-lg leading-relaxed md:text-xl">{ownWork}</p>
                  </figure>
                </RevealOnScroll>
              )}
              {otherNotes.map((note, i) => (
                <RevealOnScroll key={note.slice(0, 32)} delay={0.1 + i * 0.05}>
                  <p className="text-body-lg leading-relaxed text-muted-foreground">{note}</p>
                </RevealOnScroll>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---- 4 · On the record (only where family.ts has it) ------------------- */}
      {onRecord && (
        <section id="record" className="container scroll-mt-28 section-y" aria-labelledby="record-heading">
          <RevealOnScroll>
            <div className="grid gap-8 rounded-sm bg-kasim-900 p-6 text-cotton-100 sm:p-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-14 lg:p-12">
              <div>
                <p className="eyebrow text-cotton-200/80">On the record</p>
                <h2 id="record-heading" className="sr-only">
                  On the record
                </h2>
                {member.quote && (
                  <figure className="mt-5">
                    <blockquote className="font-display text-display-md italic leading-snug text-cotton-50">
                      “{member.quote.text.replace(/^[“"]|[”"]$/g, '')}”
                    </blockquote>
                    <figcaption className="mt-4 text-sm text-cotton-200/80">
                      {member.quote.attribution}
                    </figcaption>
                  </figure>
                )}
              </div>
              {member.honours && member.honours.length > 0 && (
                <div className="border-t border-cotton-100/15 pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
                  <p className="eyebrow text-cotton-200/80">Recognition</p>
                  <ul className="mt-5 grid gap-4">
                    {member.honours.map((h) => (
                      <li key={h} className="font-display text-lg leading-snug text-cotton-50">
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </RevealOnScroll>
        </section>
      )}

      {/* ---- 5 · Their work ---------------------------------------------------- */}
      <section
        id="work"
        className={cn('container scroll-mt-28 section-y', onRecord && 'pt-0')}
        aria-labelledby="work-heading"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <RevealOnScroll>
            <Heading id="work-heading" eyebrow="Their work" title={`Pieces by ${given}`} />
          </RevealOnScroll>
          {work.total > work.items.length && (
            <Link
              href={`/search?q=${encodeURIComponent(member.name)}`}
              className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              See all {work.total}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>

        {work.items.length > 0 ? (
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:gap-x-5 lg:grid-cols-4">
            {work.items.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} wishlisted={wishlistIds.has(product.id)} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 flex flex-col gap-5 rounded-sm border border-dashed border-border p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <p className="max-w-2xl text-body-lg text-muted-foreground">
              {work.soldTotal > 0
                ? `Every piece credited to ${member.name} has found a home.`
                : `No piece in the shop is credited to ${member.name} by name.`}{' '}
              The store names who drew a piece only where that is confirmed; everything in it comes
              out of the same household.
            </p>
            <Button asChild variant="outline" className="shrink-0">
              <Link href="/shop">
                See the shop
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}

        {work.items.length > 0 && work.soldTotal > 0 && (
          <p className="mt-6 text-sm text-muted-foreground">
            {work.soldTotal} more {work.soldTotal === 1 ? 'piece has' : 'pieces have'} already found
            a home.{' '}
            <Link href="/archive" className="font-medium text-primary underline-offset-4 hover:underline">
              See the archive
            </Link>
          </p>
        )}
      </section>

      {/* ---- 6 · The rest of the family ---------------------------------------- */}
      <section
        id="family"
        className="scroll-mt-28 border-t border-border bg-cotton-100 section-y dark:bg-card"
        aria-labelledby="family-heading"
      >
        <div className="container">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <RevealOnScroll>
              <Heading id="family-heading" eyebrow="The family" title="One household, one workshop" />
            </RevealOnScroll>
            <Link
              href="/our-story"
              className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Our story
            </Link>
          </div>

          <ul className="mt-8 grid grid-cols-2 gap-4 md:gap-5 lg:grid-cols-4">
            {others.map((m, i) => (
              <li key={m.id}>
                <RevealOnScroll delay={i * 0.05} className="h-full">
                  <Link
                    href={familyHref(m)}
                    className="group flex h-full flex-col overflow-hidden rounded-sm border border-border bg-background transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="relative block aspect-[4/5] overflow-hidden">
                      <span className="absolute inset-0 transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.03]">
                        <FamilyFrame
                          photo={familyPhoto(m)}
                          cloth={familyClothDetail}
                          wash={m.accent.wash}
                          index={family.indexOf(m)}
                          large
                          sizes="(min-width: 1024px) 22vw, 46vw"
                        />
                      </span>
                    </span>
                    <span className="flex flex-1 flex-col p-4 sm:p-5">
                      <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
                        {familyGeneration(m)}
                      </span>
                      <span className="mt-1.5 font-display text-lg leading-tight group-hover:text-primary">
                        {m.name}
                      </span>
                      <span className={cn('mt-1 text-xs font-medium uppercase tracking-[0.1em]', m.accent.text)}>
                        {m.role}
                      </span>
                      <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-primary">
                        Read {familyGivenName(m)}&rsquo;s story
                        <ArrowRight
                          className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                    </span>
                  </Link>
                </RevealOnScroll>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
