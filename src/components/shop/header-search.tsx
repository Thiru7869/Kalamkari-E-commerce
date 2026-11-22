'use client';

import { Search } from 'lucide-react';
import { SearchOverlay } from './search-overlay';
import { searchPlaceholder } from '@/content/site';
import { cn } from '@/lib/utils';

/**
 * The search control in the header.
 *
 * It looks like a field and is a button, which is the honest shape for what it
 * does: there is exactly one search on this site now, it lives in the panel,
 * and this opens it. The alternative — a real input here that submits, plus a
 * second real input in the panel — is two search implementations that will
 * drift, and a visitor who types four characters into the header only to have
 * them thrown away when the panel takes focus.
 *
 * The static hint is the reason this is not simply an icon: it names what the
 * catalogue is searchable by (pieces, cloths, motifs) without a line of
 * instructional copy. It does not move, and the control does not resize on
 * hover — the header stays still on a page nobody came here to search from.
 */
export function HeaderSearch({ className }: { className?: string }) {
  return (
    <SearchOverlay className={cn('relative', className)}>
      <button
        type="button"
        className={cn(
          'flex h-10 w-52 items-center gap-2.5 rounded-sm border border-input bg-card pl-3 pr-3 text-left text-sm',
          'transition-colors hover:border-primary/50',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          'xl:w-64',
        )}
      >
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />

        {/* The hint is visual; the button is named below. */}
        <span className="truncate text-muted-foreground" aria-hidden="true">
          {searchPlaceholder}
        </span>

        <span className="sr-only">Search for a piece, motif or cloth</span>
      </button>
    </SearchOverlay>
  );
}
