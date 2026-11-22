import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Account deleted',
  robots: { index: false, follow: false },
};

export default function AccountDeletedPage() {
  return (
    <div className="container section-y">
      <div className="mx-auto max-w-[46rem]">
        <h1 className="text-display-lg">Your account has been deleted</h1>
        <p className="mt-5 text-body-lg text-muted-foreground">
          Your sign-in, saved addresses, wishlist, bag, reviews and newsletter subscription
          have been removed, and we have sent a confirmation to your email. Records of past
          orders are kept for accounting and are no longer linked to an account.
        </p>
        <p className="mt-6">
          <Link href="/" className="text-primary underline underline-offset-4">
            Back to the shop
          </Link>
        </p>
      </div>
    </div>
  );
}
