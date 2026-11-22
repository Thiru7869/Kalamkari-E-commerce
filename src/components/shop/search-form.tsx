'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchPlaceholder } from '@/content/site';
import { cn } from '@/lib/utils';

/**
 * The search field.
 *
 * The placeholder is one static line naming what the catalogue is searchable
 * by (pieces, cloths, motifs). It used to type itself through fourteen phrases;
 * the field now draws its border and ring on focus and does nothing else.
 */
export function SearchForm({
  defaultValue = '',
  className,
  autoFocus = false,
}: {
  defaultValue?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [hasValue, setHasValue] = useState(Boolean(defaultValue));

  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const value = inputRef.current?.value.trim() ?? '';
        router.push(value ? `/search?q=${encodeURIComponent(value)}` : '/search');
      }}
    >
      <label htmlFor="site-search" className="sr-only">
        Search for a piece, motif or cloth
      </label>

      <div className="relative rounded-sm">
        <Search
          className={cn(
            'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-300',
            focused ? 'text-primary' : 'text-muted-foreground',
          )}
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          id="site-search"
          name="q"
          type="search"
          defaultValue={defaultValue}
          autoComplete="off"
          enterKeyHint="search"
          // autoFocus is only passed on /search, where searching is the sole
          // purpose of the page.
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => setHasValue(e.target.value.length > 0)}
          placeholder={searchPlaceholder}
          className={cn(
            'h-12 w-full rounded-sm border bg-card pl-10 pr-24 text-base transition-colors duration-300',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            focused ? 'border-primary/50' : 'border-input',
          )}
        />

        {hasValue && (
          <button
            type="button"
            onClick={() => {
              if (inputRef.current) {
                inputRef.current.value = '';
                inputRef.current.focus();
              }
              setHasValue(false);
              router.push('/search');
            }}
            className="absolute right-[4.75rem] top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Clear search</span>
          </button>
        )}

        <button
          type="submit"
          className="absolute right-1.5 top-1/2 inline-flex h-9 -translate-y-1/2 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-chay-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Search
        </button>
      </div>
    </form>
  );
}
