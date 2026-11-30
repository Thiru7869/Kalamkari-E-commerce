import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import Link from 'next/link';
import { contactEmail, grievanceDetails } from '@/content/site';
import { analyticsEnabled } from '@/lib/analytics';
import { assistantAiDisclosed } from '@/lib/assistant/ai-config';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What we collect, why, who else sees it, and how to see it or have it removed.',
  alternates: { canonical: '/privacy' },
};

const strong = 'font-medium text-foreground';
const linkClass = 'text-primary underline underline-offset-4';

export default function PrivacyPage() {
  const email = contactEmail();
  const grievance = grievanceDetails();
  const analytics = analyticsEnabled();
  const assistantAi = assistantAiDisclosed();

  const writeToUs = email ? (
    <a href={`mailto:${email}`} className={`${linkClass} [overflow-wrap:anywhere]`}>
      {email}
    </a>
  ) : (
    <Link href="/contact" className={linkClass}>
      the store
    </Link>
  );

  return (
    <div className="container section-y">
      <div className="mx-auto max-w-[46rem]">
        <Breadcrumbs trail={[{ label: 'Privacy' }]} />
        <h1 className="text-display-lg">Privacy</h1>
        <p className="mt-5 text-body-lg text-muted-foreground">
          A small family store does not need much data, and we do not collect much. This page
          says what we hold, why, who else sees it, and how to see it or have it removed.
        </p>

        <div className="mt-12 flex flex-col gap-10">
          <section>
            <h2 className="text-display-sm">What we collect</h2>
            <ul className="mt-4 flex list-disc flex-col gap-2.5 pl-5 leading-relaxed text-muted-foreground">
              <li>
                <strong className={strong}>When you order:</strong> your name, delivery address,
                phone number and email, what you ordered, how you paid (not your card or bank
                details), and any note you leave. We cannot post a parcel without these. You do
                not need an account to order.
              </li>
              <li>
                <strong className={strong}>If you sign in:</strong> your email, and your name and
                profile image if you use Google. Signed in, you can also save addresses and
                pieces, and see your order history.
              </li>
              <li>
                <strong className={strong}>If you ask for a return:</strong> the reason you give,
                tied to the order.
              </li>
              <li>
                <strong className={strong}>If you write a review:</strong> the review itself.
                It is published on the piece&rsquo;s page with the name on your account (or
                &ldquo;A customer&rdquo; if you have none) and the date.
              </li>
              <li>
                <strong className={strong}>If you write to us:</strong>{' '}
                whatever you put in the form, including your name, email, optional phone and
                your message.
              </li>
              <li>
                <strong className={strong}>If you join the newsletter:</strong> your email address
                and the date. Nothing else.
              </li>
              <li>
                <strong className={strong}>Technical data:</strong> your IP address, used to
                limit how fast anyone can submit forms or sign in, so that the site cannot be
                flooded. The counters that do this are kept for minutes to an hour. If a page
                fails in your browser, a short error message and the page&rsquo;s address, without
                its query string, are sent to us so we can fix it.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-display-sm">Cookies and what is kept on your device</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              We use only what the site needs to work, and nothing for advertising. None of
              these is used to follow you to other sites.
            </p>
            <ul className="mt-4 flex list-disc flex-col gap-2.5 pl-5 leading-relaxed text-muted-foreground">
              <li>
                <strong className={strong}>Your bag, saved pieces and recently viewed pieces</strong>{' '}
                before you sign in: a random identifier for the bag, and lists of piece
                identifiers. They contain no personal information.
              </li>
              <li>
                <strong className={strong}>Order access:</strong> after you place or look up an
                order, a signed cookie that lasts an hour, so you can see that order without
                signing in.
              </li>
              <li>
                <strong className={strong}>Signing in:</strong> a session cookie while you are
                signed in (up to 30 days), and short-lived cookies used to keep the sign-in itself
                secure.
              </li>
              <li>
                <strong className={strong}>Preferences kept in your browser:</strong> your
                light or dark choice, and whether you closed the announcement bar. These never
                leave your device.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-display-sm">What we do not do</h2>
            <ul className="mt-4 flex list-disc flex-col gap-2.5 pl-5 leading-relaxed text-muted-foreground">
              <li>We do not sell or rent your details to anyone.</li>
              <li>We do not run advertising trackers or tracking pixels.</li>
              {analytics ? (
                <li>
                  We count visits with a cookieless, anonymous visitor counter (Vercel Web
                  Analytics). It records which pages are viewed, with no query string and no
                  personal details, sets nothing on your device, and does not run at all if your
                  browser sends Do Not Track or Global Privacy Control.
                </li>
              ) : (
                <li>We do not use analytics or visitor-counting scripts.</li>
              )}
              <li>
                We do not add you to a mailing list because you bought something. The
                newsletter is opt-in only.
              </li>
              <li>We do not store card details. We never see them.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-display-sm">Who else sees your data</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Only the people and services needed to do what you asked for. Each acts for us, not
              for itself.
            </p>
            <ul className="mt-4 flex list-disc flex-col gap-2.5 pl-5 leading-relaxed text-muted-foreground">
              <li>
                <strong className={strong}>The courier</strong> that carries your parcel: your
                name, address and phone.
              </li>
              <li>
                <strong className={strong}>Razorpay</strong>, if you pay online. Payment details go
                directly to them and never reach our server; we receive the outcome.
              </li>
              <li>
                <strong className={strong}>Google</strong>, if you choose to sign in with it.
              </li>
              <li>
                <strong className={strong}>Our email provider</strong>, which carries the messages
                we send you (receipts, dispatch notices, sign-in links).
              </li>
              <li>
                <strong className={strong}>Our hosting and database providers</strong> (currently
                Vercel and Neon), where the site runs and where the data above is stored. Their
                servers keep ordinary request logs, which include IP addresses.
              </li>
              <li>
                <strong className={strong}>A rate-limiting service</strong>, when the store has one
                configured, which holds the short-lived counters described above.
              </li>
              {analytics && (
                <li>
                  <strong className={strong}>Vercel</strong>, for the anonymous visitor counter.
                </li>
              )}
              {assistantAi && (
                <li>
                  <strong className={strong}>Anthropic</strong>, if you use the chat assistant. What
                  you type there, with the earlier messages of that conversation, is sent to
                  Anthropic to write the reply. We do not store the conversation; it is kept only in
                  the open page and is gone when you close it. Please do not type payment details or
                  anything private into it.
                </li>
              )}
            </ul>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Our own application logs record events and order numbers, not names, email
              addresses or postal addresses.
            </p>
          </section>

          <section>
            <h2 className="text-display-sm">How long we keep it</h2>
            <ul className="mt-4 flex list-disc flex-col gap-2.5 pl-5 leading-relaxed text-muted-foreground">
              <li>
                <strong className={strong}>Orders</strong>, including the delivery address and what
                was bought, for as long as tax and accounting rules require, and in case of a
                dispute. This is the one thing we keep after you delete an account, and it is no
                longer linked to the account.
              </li>
              <li>
                <strong className={strong}>Custom design requests</strong> made before the store
                stopped taking them, and their pictures, as the record of the work, and likewise
                unlinked from an account that is deleted.
              </li>
              <li>
                <strong className={strong}>Enquiries</strong> while they are useful, then deleted.
              </li>
              <li>
                <strong className={strong}>Newsletter addresses</strong> until you unsubscribe.
              </li>
              <li>
                <strong className={strong}>Your account, addresses, wishlist and reviews</strong>{' '}
                until you delete them.
              </li>
              <li>
                <strong className={strong}>Sign-in links</strong> work once and expire after 30
                minutes; a sign-in session lasts up to 30 days.
              </li>
            </ul>
          </section>

          <section id="rights">
            <h2 className="text-display-sm">Your rights, and how to use them</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              You can see what we hold about you, correct it, have it deleted, and withdraw from
              the newsletter. If you have an account, you can do most of this yourself:
            </p>
            <ul className="mt-4 flex list-disc flex-col gap-2.5 pl-5 leading-relaxed text-muted-foreground">
              <li>
                <strong className={strong}>See it:</strong> on your{' '}
                <Link href="/account#your-data" className={linkClass}>
                  account page
                </Link>
                , &ldquo;Download my data&rdquo; gives you one file with your details, addresses,
                orders, wishlist, reviews, custom design requests and enquiries.
              </li>
              <li>
                <strong className={strong}>Correct it:</strong> edit your name, phone and
                addresses on the same page. To change the email address on an account, write to
                us.
              </li>
              <li>
                <strong className={strong}>Delete it:</strong> &ldquo;Delete your account&rdquo; on
                that page removes your sign-in, addresses, wishlist, bag, reviews and newsletter
                subscription. It is not available while an order is still on its way to you. Order
                and custom design records are kept, as described above, and are no longer linked to
                you.
              </li>
              <li>
                <strong className={strong}>Leave the newsletter:</strong> every message has a
                personal unsubscribe link that works without signing in.
              </li>
            </ul>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              If you ordered as a guest, or would rather ask a person, write to {writeToUs} and a
              person &mdash; not a system &mdash; will read it.
            </p>
            {grievance && (
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Complaints about how your data is handled go to{' '}
                <Link href="/terms#grievance" className={linkClass}>
                  {grievance.officer}
                </Link>
                .
              </p>
            )}
          </section>
        </div>

        <p className="mt-12 rounded-sm border border-border bg-muted/40 p-5 text-sm leading-relaxed text-muted-foreground">
          This page describes how the site is built and is written in plain language rather
          than legal language. Before launch it should be reviewed against the Digital
          Personal Data Protection Act, 2023 and any other regime the store sells into.
        </p>
      </div>
    </div>
  );
}
