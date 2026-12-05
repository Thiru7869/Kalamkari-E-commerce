import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exploreGroups } from '@/content/explore';
import { faqs, landingFaqs, publishedFaqs, resolvedFaqs } from '@/content/faq';
import { mainNav } from '@/content/nav';
import { announcement, footerNav, searchPlaceholder, site } from '@/content/site';

/**
 * The shape of the site's chrome: the header, the footer, the announcement and
 * the FAQ that replaced the chat assistant's knowledge base.
 */

/* -------------------------------------------------------------------------- */
/* Routes: every link in the header and footer goes somewhere that exists       */
/* -------------------------------------------------------------------------- */

const appRoot = join(process.cwd(), 'src', 'app');
const pagePaths: string[][] = [];
(function walk(dir: string, trail: string[]) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, [...trail, name]);
    else if (name === 'page.tsx') pagePaths.push(trail.filter((s) => !/^\(.*\)$/.test(s)));
  }
})(appRoot, []);

function routeExists(href: string): boolean {
  const path = href.split('#')[0].split('?')[0];
  const parts = path.split('/').filter(Boolean);
  return pagePaths.some((segments) => {
    if (segments.length === parts.length) {
      return segments.every((s, i) => /^\[[^.\]]+\]$/.test(s) || s === parts[i]);
    }
    // `[[...category]]` and `[...slug]` catch-alls.
    const last = segments[segments.length - 1];
    if (last && /^\[\[?\.\.\./.test(last)) {
      return segments.slice(0, -1).every((s, i) => /^\[[^.\]]+\]$/.test(s) || s === parts[i]);
    }
    return false;
  });
}

const flatten = (items: readonly { href: string; children?: readonly { href: string }[] }[]): string[] =>
  items.flatMap((i) => [i.href, ...(i.children?.map((c) => c.href) ?? [])]);

describe('navigation', () => {
  it('is five short doors, and Collections is inside the Shop menu rather than a door of its own', () => {
    // No Home item: the wordmark is the home link (and the phone tab bar has its own).
    expect(mainNav.map((i) => i.label)).toEqual(['Shop', 'New', 'About us', 'Heritage', 'Contact']);
    expect(new Set(mainNav.map((i) => i.href)).size).toBe(mainNav.length);
    const shop = mainNav.find((i) => i.label === 'Shop');
    expect(shop?.children?.some((c) => c.href === '/collections')).toBe(true);
  });

  it('every header link points at a page that exists', () => {
    for (const href of flatten(mainNav)) expect(routeExists(href), href).toBe(true);
  });

  it('every link at the foot of /collections points at a page that exists', () => {
    for (const group of exploreGroups) for (const link of group.links) expect(routeExists(link.href), link.href).toBe(true);
  });

  it('every footer link points at a page that exists', () => {
    for (const group of footerNav) for (const link of group.links) expect(routeExists(link.href), link.href).toBe(true);
  });

  it('the footer has four groups and lists no destination twice', () => {
    expect(footerNav.map((g) => g.title)).toEqual(['Shop', 'Collections', 'The Craft', 'Help']);
    const seen = new Set<string>();
    for (const group of footerNav) {
      for (const link of group.links) {
        expect(seen.has(link.href), link.href).toBe(false);
        seen.add(link.href);
      }
    }
    // Track-an-order and the shipping terms are each reachable from the footer.
    const hrefs = footerNav.flatMap((g) => g.links.map((l) => l.href));
    for (const needed of ['/orders/track', '/shipping', '/care', '/faq', '/contact', '/account', '/wishlist', '/collections']) {
      expect(hrefs, needed).toContain(needed);
    }
  });
});

describe('the announcement', () => {
  it('states shipping and delivery from the same settings as the shipping page', () => {
    const free = (site.shipping.freeAbove / 100).toLocaleString('en-IN');
    expect(announcement.shipping).toBe(`Free shipping in India above ₹${free}`);
    expect(announcement.delivery).toContain(site.shipping.domesticDays);
    // The time runs from dispatch, as the shipping page says; it is not a promise from the order.
    expect(announcement.delivery).toMatch(/from dispatch/);
  });

  it('says nothing about the craft: that is argued at length on the pages below', () => {
    const text = `${announcement.shipping} ${announcement.delivery}`.toLowerCase();
    for (const word of ['dye', 'natural', 'twenty-three', 'hand-painted', 'one of one']) {
      expect(text).not.toContain(word);
    }
  });
});

describe('search placeholder', () => {
  it('is one static line naming pieces, cloths and motifs', () => {
    expect(typeof searchPlaceholder).toBe('string');
    expect(searchPlaceholder).toMatch(/sarees/i);
    expect(searchPlaceholder).toMatch(/cloths/i);
    expect(searchPlaceholder).toMatch(/motifs/i);
  });
});

/* -------------------------------------------------------------------------- */
/* The FAQ, now that it owns the answers the assistant used to hold              */
/* -------------------------------------------------------------------------- */

describe('the FAQ', () => {
  it('has a written answer for every published question', () => {
    const resolved = resolvedFaqs();
    expect(resolved.length).toBe(publishedFaqs.length);
    for (const faq of resolved) expect(faq.answer.trim().length, faq.id).toBeGreaterThan(40);
  });

  it('kept the twelve answers that moved out of the assistant', () => {
    const ids = publishedFaqs.map((f) => f.id);
    for (const id of [
      'what-is-kalamkari', 'the-process', 'natural-dyes', 'block-vs-pen', 'what-we-avoid', 'price',
      'one-of-one', 'shipping', 'care', 'the-family', 'visit', 'custom',
    ]) {
      expect(ids, id).toContain(id);
    }
  });

  it('no answer speaks as a chat assistant ("tell me", "I can point you", "ask Lakshmi")', () => {
    for (const faq of resolvedFaqs()) {
      expect(faq.answer, faq.id).not.toMatch(/\b(tell me|I can point|I am an AI|ask lakshmi|in the corner of the screen)\b/i);
    }
  });

  it('reads figures that live elsewhere from their source instead of retyping them', () => {
    const by = Object.fromEntries(resolvedFaqs().map((f) => [f.id, f.answer]));
    expect(by['shipping']).toContain(site.shipping.domesticDays);
    expect(by['shipping']).toContain((site.shipping.freeAbove / 100).toLocaleString('en-IN'));
    expect(by['the-process']).toContain(String(site.craft.steps));
  });

  it('the landing set resolves, and a draft can never be featured', () => {
    expect(landingFaqs().length).toBeGreaterThan(0);
    for (const f of faqs.filter((q) => q.draft)) expect(publishedFaqs.some((p) => p.id === f.id)).toBe(false);
  });

  it('every link inside an answer points at a page that exists', () => {
    for (const faq of resolvedFaqs()) {
      if (faq.link) expect(routeExists(faq.link.href), `${faq.id}: ${faq.link.href}`).toBe(true);
    }
  });
});
