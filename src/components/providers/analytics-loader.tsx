'use client';

import { useEffect } from 'react';
import { stripQueryAndHash, visitorOptedOut } from '@/lib/analytics';

/**
 * The optional visitor counter, fetched only after the page has settled.
 *
 * Rendered by the root layout only when `NEXT_PUBLIC_ANALYTICS=1`, so with it
 * off there is no component, no import and no script. With it on, the counter's
 * code is requested in an idle moment (a dynamic import), never during load,
 * so it cannot move LCP or compete with the page's own scripts.
 *
 * Cookieless and anonymous: it sets no cookie and stores nothing on the device.
 * It is skipped for visitors who send Do Not Track or Global Privacy Control,
 * and every event's URL has its query string and fragment removed before it is
 * sent.
 */
export function AnalyticsLoader() {
  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (visitorOptedOut({ doNotTrack: nav.doNotTrack, globalPrivacyControl: nav.globalPrivacyControl })) return;

    const start = () => {
      void import('@vercel/analytics').then(({ inject }) => {
        inject({
          framework: 'next',
          beforeSend: (event) => ({ ...event, url: stripQueryAndHash(event.url) }),
        });
      });
    };

    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(start, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(start, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  return null;
}
