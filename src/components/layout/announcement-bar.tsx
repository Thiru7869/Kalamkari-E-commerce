'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { announcement } from '@/content/site';

/**
 * The line above the header: shipping cost and delivery time, and nothing else.
 *
 * Static. It used to be a marquee of eight lines, which moved, had to pause on
 * hover and focus, had a second reduced-motion mode, and clipped its own text on
 * purpose so the layout audit needed an exemption for it. One true sentence needs
 * none of that.
 *
 * It closes, and stays closed. Dismissal is remembered, so it is not an
 * interruption repeated on every page.
 */
export function AnnouncementBar() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const close = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem('svl_announce', '1');
      // Keep the pre-paint script and this component in agreement, so a client
      // navigation does not bring the bar back for the rest of the session.
      document.documentElement.dataset.announce = 'closed';
    } catch {
      /* Storage unavailable. It closes for this page load and that is enough. */
    }
  };

  return (
    <div
      // Rendered on the server and hidden before paint by the inline script in
      // the layout when it has been dismissed. Deciding this in an effect
      // instead would either shift the whole page down on every first load, or
      // flash the bar at everyone who has already closed it.
      data-announce-bar
      className="relative border-b border-border/60 bg-kasim-900 text-cotton-200"
    >
      {/* Edge to edge, on the header's own side margins: the two facts sit at
          either end on a wider screen instead of one line bunched in the
          middle. On a phone only the shipping line shows, centred. */}
      <p className="mx-auto flex min-h-9 w-full items-center justify-center gap-6 py-2 pl-5 pr-12 text-label uppercase tracking-[0.14em] sm:justify-between sm:pl-6 sm:pr-14 lg:pl-8 lg:pr-16 xl:pl-10 2xl:pl-14 2xl:pr-20">
        <span>{announcement.shipping}</span>
        <span className="hidden sm:inline">{announcement.delivery}</span>
      </p>

      <button
        type="button"
        onClick={close}
        className="absolute right-0 top-0 flex h-full min-h-9 w-11 items-center justify-center text-cotton-200/70 transition-colors hover:text-cotton-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cotton-100/60"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="sr-only">Close announcement</span>
      </button>
    </div>
  );
}
