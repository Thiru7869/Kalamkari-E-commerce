import { describe, expect, it } from 'vitest';
import { MAX_REPORTS, parseCspReports } from '@/lib/csp-report';

describe('parseCspReports', () => {
  it('reads the legacy report-uri shape and keeps only origins and paths', () => {
    const [v] = parseCspReports({
      'csp-report': {
        'document-uri': 'https://shop.example/orders/track?number=SVL-1&email=a@b.in',
        'violated-directive': 'script-src-elem',
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'https://evil.example/x.js?token=secret',
        'source-file': 'https://shop.example/_next/static/chunk.js?v=3',
        disposition: 'report',
      },
    });
    expect(v).toEqual({
      directive: 'script-src-elem',
      blocked: 'https://evil.example',
      page: '/orders/track',
      source: 'https://shop.example/_next/static/chunk.js',
      disposition: 'report',
    });
    expect(JSON.stringify(v)).not.toMatch(/secret|a@b\.in|SVL-1/);
  });

  it('reads the Reporting API shape, several at a time', () => {
    const found = parseCspReports([
      { type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'data', documentURL: 'https://shop.example/', disposition: 'report' } },
      { type: 'deprecation', body: {} },
      { type: 'csp-violation', body: { effectiveDirective: 'script-src', blockedURL: 'inline', documentURL: 'https://shop.example/cart?x=1' } },
    ]);
    expect(found.map((v) => [v.directive, v.blocked, v.page])).toEqual([
      ['img-src', 'data', '/'],
      ['script-src', 'inline', '/cart'],
    ]);
  });

  it('turns data: and blob: URLs into their scheme and keeps keywords', () => {
    const blocked = (uri: string) =>
      parseCspReports({ 'csp-report': { 'effective-directive': 'img-src', 'blocked-uri': uri } })[0].blocked;
    expect(blocked('data:image/png;base64,AAAA')).toBe('data');
    expect(blocked('blob:https://shop.example/abc')).toBe('blob');
    expect(blocked('eval')).toBe('eval');
    expect(blocked('<script>alert(1)</script>')).toBe('unknown');
  });

  it('ignores anything that is not a report, without throwing', () => {
    for (const junk of [null, undefined, 1, 'x', [], {}, { 'csp-report': 'nope' }, [null, 3], { 'csp-report': {} }]) {
      expect(parseCspReports(junk)).toEqual([]);
    }
  });

  it('caps how many it reads and how long any field can be', () => {
    const many = Array.from({ length: 100 }, () => ({
      type: 'csp-violation',
      body: { effectiveDirective: 'x'.repeat(5000), blockedURL: 'inline', documentURL: 'https://s.example/' },
    }));
    const found = parseCspReports(many);
    expect(found).toHaveLength(MAX_REPORTS);
    expect(found[0].directive.length).toBeLessThanOrEqual(200);
  });
});
