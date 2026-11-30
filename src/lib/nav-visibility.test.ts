import { describe, expect, it } from 'vitest';
import { mainNav } from '@/content/nav';
import { isActiveHref } from './nav-visibility';

describe('main navigation', () => {
  it('lists Shop, so its menu is reachable from every page including the home page', () => {
    expect(mainNav.map((i) => i.label)).toContain('Shop');
  });

  it('has no Home item (the wordmark is the home link) and never lists a link twice', () => {
    const hrefs = mainNav.map((i) => i.href);
    expect(hrefs).not.toContain('/');
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('isActiveHref', () => {
  it('matches / only on the home page', () => {
    expect(isActiveHref('/', '/')).toBe(true);
    expect(isActiveHref('/', '/shop')).toBe(false);
  });
  it('matches a section and its children, not a sibling prefix', () => {
    expect(isActiveHref('/shop', '/shop')).toBe(true);
    expect(isActiveHref('/shop', '/shop/sarees')).toBe(true);
    expect(isActiveHref('/shop', '/shopping')).toBe(false);
  });
});
