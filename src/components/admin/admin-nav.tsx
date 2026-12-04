'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/** The admin's section links, with the section being viewed marked. */
export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin" className="-mb-px">
      <ul className="flex gap-1 overflow-x-auto no-scrollbar">
        {items.map((item) => {
          // Overview is the root of every admin URL, so it matches only itself.
          const active =
            pathname === item.href || (item.href !== '/admin' && pathname.startsWith(`${item.href}/`));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm transition-colors focus-visible:ring-inset focus-visible:ring-offset-0',
                  active
                    ? 'border-primary font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
