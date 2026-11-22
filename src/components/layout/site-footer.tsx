import Link from 'next/link';
import { MapPin } from 'lucide-react';
import {
  businessDetails,
  contactEmail,
  contactPhone,
  footerNav,
  grievanceDetails,
  site,
} from '@/content/site';
import { NewsletterForm } from '@/components/forms/newsletter-form';
import { SocialLinks } from './social-links';
import { BrandName } from './wordmark';

const legalLink =
  'inline-flex items-center py-3 -my-3 transition-colors hover:text-cotton-50';

/**
 * The footer: what the shop is, where to find it, the three groups of links, and
 * the legal row.
 *
 * Everything that is the store's to supply — an email, a phone number, the
 * registered name and address, a grievance officer — renders only when it has
 * been published, through the same guards the rest of the site uses. An empty
 * footer line is better than a dead `mailto:` or an invented registration.
 *
 * It used to end with the name set a second time at the width of the page, over
 * a gold gradient rule, and the name in the top corner shimmered on hover. The
 * name is in the footer once, as text; the rest was decoration.
 */
export function SiteFooter() {
  const year = new Date().getFullYear();
  const email = contactEmail();
  const phone = contactPhone();
  const seller = businessDetails();
  const grievance = grievanceDetails();

  return (
    <footer className="mt-24 border-t border-border bg-kasim-900 text-cotton-200">
      <div className="container section-y">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div className="max-w-sm">
            <BrandName as="p" align="left" className="text-3xl text-cotton-50" />
            <p className="mt-3 text-sm leading-relaxed text-cotton-200/80">{site.description}</p>

            <a
              href={site.location.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-start gap-2.5 rounded-sm text-sm text-cotton-200/90 underline-offset-4 transition-colors hover:text-cotton-50 hover:underline"
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {site.location.town}, {site.location.district}
                <br />
                {site.location.state} {site.location.postalCode}
              </span>
            </a>

            {/* Only the channels the store has published. `break-all`: an
                email address has no break opportunity in it, and one of forty
                characters pushed /contact off a 320px phone once already. */}
            {(email || phone) && (
              <ul className="mt-4 flex flex-col gap-1 text-sm text-cotton-200/90">
                {email && (
                  <li>
                    <a
                      href={`mailto:${email}`}
                      className="inline-flex min-h-[2.25rem] items-center break-all underline-offset-4 hover:text-cotton-50 hover:underline"
                    >
                      {email}
                    </a>
                  </li>
                )}
                {phone && (
                  <li>
                    <a
                      href={`tel:${phone.replace(/\s/g, '')}`}
                      className="inline-flex min-h-[2.25rem] items-center underline-offset-4 hover:text-cotton-50 hover:underline"
                    >
                      {phone}
                    </a>
                  </li>
                )}
              </ul>
            )}

            <div className="mt-8">
              <NewsletterForm />
            </div>

            {/* Renders nothing at all until the store publishes a handle — a
                row of icons where two go nowhere reads as an abandoned site. */}
            <SocialLinks className="mt-7" tone="inverse" size="sm" />
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
            {footerNav.map((group) => (
              <div key={group.title}>
                <h2 className="font-sans text-label font-semibold uppercase tracking-[0.16em] text-cotton-200/60">
                  {group.title}
                </h2>
                <ul className="mt-4 flex flex-col gap-0.5">
                  {group.links.map((link) => (
                    <li key={link.href + link.label}>
                      {/*
                        `flex`, not `inline-flex`. An inline-flex box sizes to
                        max-content, so "Shipping & Returns" held its full
                        151px inside a 118px column on a 320px phone and hung
                        off the side of the page. As a block-level flex item it
                        takes the column's width and the label wraps — and the
                        whole row becomes the touch target, which is the better
                        answer on a phone anyway.
                      */}
                      <Link
                        href={link.href}
                        className="-mx-1 flex min-h-[2.25rem] items-center rounded-sm px-1 text-sm text-cotton-200/85 transition-colors duration-swift ease-swift hover:text-cotton-50"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-14 border-t border-cotton-200/15 pt-7">
          {/* The seller's registered details, once the store has supplied them
              (see `site.business`). Required on a site that takes payment, and
              a plausible-looking placeholder would be worse than none. */}
          {seller && (
            <p className="mb-5 max-w-2xl text-xs leading-relaxed text-cotton-200/70">
              {seller.legalName && <span className="font-medium">{seller.legalName}. </span>}
              {seller.address.length > 0 && <span>{seller.address.join(', ')}. </span>}
              {seller.gstin && <span>GSTIN {seller.gstin}.</span>}
            </p>
          )}

          <div className="flex flex-col gap-4 text-xs text-cotton-200/60 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {year} {site.name}. Every piece hand-painted in {site.location.town}.
            </p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              <li>
                <Link href="/privacy" className={legalLink}>
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/terms" className={legalLink}>
                  Terms
                </Link>
              </li>
              <li>
                <Link href="/shipping" className={legalLink}>
                  Shipping &amp; Returns
                </Link>
              </li>
              {grievance && (
                <li>
                  <Link href="/terms#grievance" className={legalLink}>
                    Grievances
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <p className="mt-5 max-w-2xl text-xs leading-relaxed text-cotton-200/70">
            Srikalahasti Kalamkari holds a registered Geographical Indication. Small
            irregularities in line, colour depth and repeat are inherent to hand painting
            with natural dye — they are how the work is identified, not defects.
          </p>
        </div>
      </div>
    </footer>
  );
}
