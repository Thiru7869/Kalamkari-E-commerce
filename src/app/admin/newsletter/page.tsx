import type { Metadata } from 'next';
import { Download } from 'lucide-react';
import { requireAdmin } from '@/lib/require-admin';
import { prisma } from '@/lib/prisma';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Newsletter', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminNewsletterPage() {
  await requireAdmin();
  const count = await prisma.newsletterSubscriber.count();

  return (
    <div>
      <h1 className="text-display-sm">Newsletter</h1>
      <p className="mt-3 text-muted-foreground">
        <span className="tabular">{count}</span> {count === 1 ? 'person has' : 'people have'} subscribed.
      </p>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">
        The export has each address and the personal unsubscribe link that must go at the foot of
        anything you send them. This site does not send newsletters itself.
      </p>
      <Button asChild variant="outline" className="mt-6">
        <a href="/admin/newsletter/export" download>
          <Download aria-hidden="true" />
          Download subscribers (CSV)
        </a>
      </Button>
    </div>
  );
}
