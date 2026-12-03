import Link from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Plain facts, each a link to the page that sets it out. */
export function TrustRow({
  items,
  className,
}: {
  items: { text: string; href: string }[];
  className?: string;
}) {
  return (
    <ul aria-label="What stands behind the work" className={cn('flex flex-wrap gap-x-7 gap-y-1', className)}>
      {items.map((item) => (
        <li key={item.text} className="min-w-0">
          <Link
            href={item.href}
            className="inline-flex min-h-[2.75rem] items-center gap-2 rounded-sm text-sm leading-snug text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
            {item.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}
