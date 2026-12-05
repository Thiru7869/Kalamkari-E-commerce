import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminListHref } from '@/lib/admin-list';
import { pageList } from '@/lib/type-catalogue';

/**
 * Search box and pager for the admin lists. Both are plain links and a GET
 * form, so they work without script and every state has a URL.
 */

export function AdminSearch({
  action,
  q,
  label,
  placeholder,
  hidden,
}: {
  action: string;
  q: string;
  label: string;
  placeholder: string;
  /** Filters to carry through a search, as hidden inputs. */
  hidden?: Record<string, string | undefined>;
}) {
  return (
    <form action={action} role="search" className="mt-6 flex max-w-xl gap-2">
      {Object.entries(hidden ?? {}).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <label htmlFor="admin-q" className="sr-only">
        {label}
      </label>
      <Input id="admin-q" name="q" type="search" defaultValue={q} placeholder={placeholder} maxLength={100} />
      <Button type="submit" variant="outline">
        Search
      </Button>
    </form>
  );
}

export function AdminPager({
  basePath,
  page,
  pages,
  total,
  noun,
  q,
  filter,
}: {
  basePath: string;
  page: number;
  pages: number;
  total: number;
  noun: string;
  q: string;
  filter?: { key: string; value?: string };
}) {
  const href = (p: number) => adminListHref(basePath, { q, page: p, filter });
  const linkClass =
    'inline-flex h-11 min-w-11 items-center justify-center rounded-sm border px-3 text-sm transition-colors';

  return (
    <nav aria-label={`${noun} pages`} className="mt-6 flex flex-wrap items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 0 ? `No ${noun}` : `${total} ${total === 1 ? noun.replace(/s$/, '') : noun}`}
        {pages > 1 && ` · page ${page} of ${pages}`}
      </p>

      {pages > 1 && (
        <ul className="flex flex-wrap items-center gap-1.5">
          {page > 1 && (
            <li>
              <Link href={href(page - 1)} rel="prev" className={`${linkClass} border-border`}>
                Previous
              </Link>
            </li>
          )}
          {pageList(page, pages).map((entry, i) =>
            entry === 'gap' ? (
              <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted-foreground">
                …
              </li>
            ) : (
              <li key={entry}>
                <Link
                  href={href(entry)}
                  aria-current={entry === page ? 'page' : undefined}
                  aria-label={`Page ${entry}`}
                  className={`${linkClass} ${
                    entry === page ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                  }`}
                >
                  {entry}
                </Link>
              </li>
            ),
          )}
          {page < pages && (
            <li>
              <Link href={href(page + 1)} rel="next" className={`${linkClass} border-border`}>
                Next
              </Link>
            </li>
          )}
        </ul>
      )}
    </nav>
  );
}
