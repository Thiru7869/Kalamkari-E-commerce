'use client';

import { usePathname } from 'next/navigation';

/** The pages that carry the footer: the header's doors, with the shop's categories. */
const FOOTER_PAGES = ['/', '/shop', '/collections/new-arrivals', '/our-story', '/heritage', '/contact'];

export function showsFooter(pathname: string): boolean {
  return FOOTER_PAGES.includes(pathname) || pathname.startsWith('/shop/');
}

/**
 * The footer on the main pages only (the owner's choice, 2026-12-02). Every
 * other page gets a little room at its foot instead, so its last line does not
 * sit on the edge of the window. The footer stays a server component: it is
 * passed in as a child.
 */
export function FooterGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (showsFooter(pathname)) return <>{children}</>;
  return <div aria-hidden="true" className="h-12 md:h-16" />;
}
