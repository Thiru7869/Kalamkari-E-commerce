/**
 * Whether `href` is the current section. `/` matches only itself.
 *
 * Shared by the desktop nav, the drawer and the phone tab bar so the three
 * cannot disagree about which item is current.
 *
 * There used to be a `visibleNav()` here that hid the Shop item on `/`, on the
 * argument that the home page's own buttons made it a duplicate. It made the
 * header differ between pages and kept the Shop mega menu off the one page most
 * first visits land on, so the header is now the same list everywhere.
 */
export function isActiveHref(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
