import Link from 'next/link';
import { Suspense } from 'react';
import { Heart, Search, ShoppingBag, User } from 'lucide-react';
import { getCartCount } from '@/lib/cart';
import { auth } from '@/auth';
import { mainNav } from '@/content/nav';
import { MobileMenu } from './mobile-menu';
import { DesktopNav } from './desktop-nav';
import { Wordmark } from './wordmark';
import { HeaderShell } from './header-shell';
import { ThemeToggle } from './theme-toggle';
import { AnnouncementBar } from './announcement-bar';
import { HeaderSearch } from '@/components/shop/header-search';
import { SearchOverlay } from '@/components/shop/search-overlay';
import { cn } from '@/lib/utils';

/**
 * The visible name of an icon-only control, on hover and keyboard focus.
 *
 * Purely visual — `aria-hidden`, because every control already carries its
 * name in an `sr-only` span and a second copy would be read twice. Hidden on
 * devices without hover, where it could only ever appear stuck after a tap.
 *
 * Centred with `inset-x-0` + `mx-auto` + `w-max` rather than a translate, so
 * `transform` stays free (see "Transform is one property" in CLAUDE.md), and
 * `invisible` until shown so the layout audit never measures it at rest. The
 * last control anchors it to its right edge instead, so it cannot hang past the
 * viewport.
 */
function IconTip({ children, end = false }: { children: React.ReactNode; end?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none invisible absolute top-full z-50 mt-1 w-max whitespace-nowrap rounded-sm bg-foreground px-2 py-1 text-xs font-medium text-background opacity-0 shadow-sm',
        'transition-opacity duration-150 motion-reduce:transition-none',
        'group-hover/icon:visible group-hover/icon:opacity-100 group-focus-visible/icon:visible group-focus-visible/icon:opacity-100',
        '[@media(hover:none)]:hidden',
        end ? 'right-0' : 'inset-x-0 mx-auto',
      )}
    >
      {children}
    </span>
  );
}

const iconButton =
  'group/icon relative h-11 w-11 items-center justify-center rounded-sm transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

async function CartBadge() {
  const count = await getCartCount();
  if (count === 0) return null;
  return (
    <span
      className="tabular absolute -right-0.5 -top-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-primary px-1 text-label font-semibold text-primary-foreground"
      aria-hidden="true"
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

async function CartCountLabel() {
  const count = await getCartCount();
  return <span className="sr-only">{count === 0 ? 'Cart, empty' : `Cart, ${count} items`}</span>;
}

export async function SiteHeader() {
  const session = await auth();

  return (
    <HeaderShell>
      {/* Shipping cost and delivery time, static. Closes, and stays closed. */}
      <AnnouncementBar />

      {/* `relative`: the Shop mega panel is positioned against this row, so it
          spans the container instead of hanging off one nav item. */}
      <div className="relative mx-auto flex h-16 w-full items-center gap-2 px-5 sm:px-6 md:h-20 md:gap-3 lg:px-8 xl:px-[max(var(--page-gutter),calc((100%-var(--page-max))/2+var(--page-gutter)))]">
        {/* Follows `DesktopNav`, which now appears at `lg` rather than `md` —
            see the note there. The drawer is the navigation for everything
            below that, tablets included. */}
        <div className="flex shrink-0 items-center gap-1 lg:hidden">
          <MobileMenu isSignedIn={Boolean(session?.user)} />
        </div>

        {/*
          `min-w-0`, not `shrink-0`. A flex item defaults to `min-width:auto`,
          which refuses to shrink below its content — so the wordmark used to
          hold its full 256px on a 320px screen and push the cart button off
          the edge rather than give up a pixel.
        */}
        <Link
          href="/"
          // `lg:mr-5` buys the gutter the nav swallowed. With the nav arriving
          // at `lg`, "Sri Vijaya Lakshmi" and "Shop" ended up eight pixels
          // apart — the name read as the first item of the menu rather than as
          // the shop it belongs to. The nav gives the space back through its
          // own tightened padding at the same breakpoint, so the row is no
          // wider than it was.
          className="flex min-w-0 items-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring md:mr-2 lg:mr-5"
        >
          <Wordmark />
          {/* No aria-label: the visible wordmark names the link, so the spoken name
              contains the visible text (WCAG 2.5.3). "home" is added after it. */}
          <span className="sr-only">, home</span>
        </Link>

        <DesktopNav items={mainNav} />

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {/*
            Both of these open the panel over the current page rather than
            navigating to /search. Looking something up should not cost the
            visitor the page they were reading — and on a site made of
            long-form pages, it used to cost them two navigations to change
            their mind. /search is still there, and Enter still goes to it.
          */}
          {/*
            The inline search field costs about 200px and now waits for `xl`.

            At `lg` the row is 960px of content against a 500px nav and a
            420px control cluster — the field was the difference between the
            wordmark having 204px and having 4px, and a search box is worth
            less than the name of the shop. The icon below opens the identical
            overlay, so nothing is lost between 1024px and 1279px except a
            visible input.
          */}
          <div className="hidden xl:block">
            <HeaderSearch className="mx-1" />
          </div>

          <SearchOverlay>
            <button type="button" className={cn(iconButton, 'inline-flex xl:hidden')}>
              <Search className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
              <span className="sr-only">Search</span>
              <IconTip>Search</IconTip>
            </button>
          </SearchOverlay>

          <ThemeToggle className="hidden sm:inline-flex" />

          {/* The account was reachable on a phone (the drawer) and from the footer,
              but not from the desktop header. Signed out, /account is the
              sign-in page, so one link serves both. */}
          <Link href="/account" className={cn(iconButton, 'hidden sm:inline-flex')}>
            <User className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
            <span className="sr-only">{session?.user ? 'Your account' : 'Sign in'}</span>
            <IconTip>{session?.user ? 'Your account' : 'Sign in'}</IconTip>
          </Link>

          <Link href="/wishlist" className={cn(iconButton, 'hidden sm:inline-flex')}>
            <Heart className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
            <span className="sr-only">Wishlist</span>
            <IconTip>Wishlist</IconTip>
          </Link>

          <Link href="/cart" className={cn(iconButton, 'inline-flex')}>
            <ShoppingBag className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
            <Suspense fallback={null}>
              <CartBadge />
            </Suspense>
            <Suspense fallback={<span className="sr-only">Cart</span>}>
              <CartCountLabel />
            </Suspense>
            <IconTip end>Bag</IconTip>
          </Link>
        </div>
      </div>
    </HeaderShell>
  );
}
