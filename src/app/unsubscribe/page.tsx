import type { Metadata } from 'next';
import Link from 'next/link';
import { getAuthSecret } from '@/lib/env';
import { maskEmail, readUnsubscribe } from '@/lib/unsubscribe-token';
import { UnsubscribeForm } from '@/components/forms/unsubscribe-form';

export const metadata: Metadata = {
  title: 'Unsubscribe',
  robots: { index: false, follow: false },
};

type Search = Promise<{ t?: string }>;

/**
 * Opening the link changes nothing. A mail client or security scanner that
 * fetches every link in a message must not be able to unsubscribe somebody, so
 * the removal is a button on this page.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Search }) {
  const { t } = await searchParams;
  const email = readUnsubscribe(t, getAuthSecret());

  return (
    <div className="container section-y">
      <div className="mx-auto max-w-[46rem]">
        <h1 className="text-display-lg">Unsubscribe</h1>
        {email && t ? (
          <UnsubscribeForm token={t} maskedEmail={maskEmail(email)} />
        ) : (
          <p className="mt-6 text-body-lg text-muted-foreground">
            That link is not valid. Use the link at the bottom of the email, or{' '}
            <Link href="/contact" className="text-primary underline underline-offset-4">
              write to the store
            </Link>{' '}
            and a person will take you off the list.
          </p>
        )}
      </div>
    </div>
  );
}
