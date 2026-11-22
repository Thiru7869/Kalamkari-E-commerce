import { describe, expect, it } from 'vitest';
import { adminListHref, pageWindow, parseAdminList } from '@/lib/admin-list';

describe('parseAdminList', () => {
  it('defaults to page 1 and no search', () => {
    expect(parseAdminList({})).toEqual({ q: '', page: 1, filter: undefined });
  });

  it('reads and clamps the page', () => {
    expect(parseAdminList({ page: '3' }).page).toBe(3);
    expect(parseAdminList({ page: '0' }).page).toBe(1);
    expect(parseAdminList({ page: '-4' }).page).toBe(1);
    expect(parseAdminList({ page: 'abc' }).page).toBe(1);
    expect(parseAdminList({ page: '2.5' }).page).toBe(1);
    expect(parseAdminList({ page: '99999' }).page).toBe(10_000);
    expect(parseAdminList({ page: '123456789' }).page).toBe(1);
  });

  it('takes the first of repeated parameters', () => {
    expect(parseAdminList({ page: ['4', '9'], q: ['a', 'b'] })).toMatchObject({ page: 4, q: 'a' });
  });

  it('trims, collapses and caps the search', () => {
    expect(parseAdminList({ q: '  svl   4k  ' }).q).toBe('svl 4k');
    expect(parseAdminList({ q: 'x'.repeat(500) }).q).toHaveLength(100);
  });

  it('returns a filter value only when asked for one', () => {
    expect(parseAdminList({ status: 'SHIPPED' }, 'status').filter).toBe('SHIPPED');
    expect(parseAdminList({ status: 'SHIPPED' }).filter).toBeUndefined();
    expect(parseAdminList({ status: ' ' }, 'status').filter).toBeUndefined();
  });
});

describe('pageWindow', () => {
  it('computes skip and page count', () => {
    expect(pageWindow(1, 60)).toEqual({ page: 1, pages: 3, skip: 0, take: 25, outOfRange: false });
    expect(pageWindow(3, 60)).toEqual({ page: 3, pages: 3, skip: 50, take: 25, outOfRange: false });
  });

  it('flags a page past the end and clamps to the last', () => {
    expect(pageWindow(9, 60)).toMatchObject({ page: 3, outOfRange: true });
  });

  it('an empty list has one page and is never out of range', () => {
    expect(pageWindow(1, 0)).toEqual({ page: 1, pages: 1, skip: 0, take: 25, outOfRange: false });
  });

  it('an exact multiple does not add an empty page', () => {
    expect(pageWindow(2, 50).pages).toBe(2);
    expect(pageWindow(3, 50)).toMatchObject({ page: 2, outOfRange: true });
  });
});

describe('adminListHref', () => {
  it('omits defaults', () => {
    expect(adminListHref('/admin/orders', {})).toBe('/admin/orders');
    expect(adminListHref('/admin/orders', { page: 1 })).toBe('/admin/orders');
  });

  it('carries filter, search and page', () => {
    expect(
      adminListHref('/admin/orders', { filter: { key: 'status', value: 'SHIPPED' }, q: 'svl 4k', page: 3 }),
    ).toBe('/admin/orders?status=SHIPPED&q=svl+4k&page=3');
  });
});
