'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { contactEmail } from '@/content/site';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const email = contactEmail();

  useEffect(() => {
    // The digest is the only part safe to show a visitor; the message may
    // contain internals. The report goes to /api/client-error, which logs it
    // beside the server-side line for the same digest.
    // Imported on demand so the reporter is its own chunk, fetched only when an
    // error actually happens, and never counted in any page's first-load JS.
    void import('@/lib/report-client-error').then((m) => m.reportClientError(error, 'route'));
  }, [error]);

  return (
    <div className="container section-y-lg">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="text-display-md">Something went wrong at our end</h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          Not your fault. Try again — and if it keeps happening, tell us and we will fix it.
        </p>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button size="lg" onClick={reset}>
            Try again
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">Back to the store</Link>
          </Button>
        </div>

        {error.digest && (
          <p className="tabular mt-8 text-xs text-muted-foreground">
            Reference: {error.digest}
          </p>
        )}

        <p className="mt-6 text-sm text-muted-foreground">
          {/* `overflow-wrap:anywhere` on the address: it is one
              forty-character word with no break opportunity in it. See the
              note on /contact. */}
          {email ? (
            <a
              href={`mailto:${email}`}
              className="text-primary underline underline-offset-4 [overflow-wrap:anywhere]"
            >
              {email}
            </a>
          ) : (
            <Link href="/contact" className="text-primary underline underline-offset-4">
              Write to the store
            </Link>
          )}
        </p>
      </div>
    </div>
  );
}
