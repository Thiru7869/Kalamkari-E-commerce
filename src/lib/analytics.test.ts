import { describe, expect, it } from 'vitest';
import { analyticsEnabled, stripQueryAndHash, visitorOptedOut } from '@/lib/analytics';

describe('analytics switch', () => {
  it('is off by default and for anything but exactly "1"', () => {
    expect(analyticsEnabled({})).toBe(false);
    for (const v of ['', '0', 'true', 'yes', '2', ' 1']) {
      expect(analyticsEnabled({ NEXT_PUBLIC_ANALYTICS: v })).toBe(false);
    }
    expect(analyticsEnabled({ NEXT_PUBLIC_ANALYTICS: '1' })).toBe(true);
  });
});

describe('stripQueryAndHash', () => {
  it('removes everything a person could have typed or been sent', () => {
    expect(stripQueryAndHash('https://s.example/orders/track?number=SVL-1&email=a@b.in#x')).toBe(
      'https://s.example/orders/track',
    );
    expect(stripQueryAndHash('https://s.example/unsubscribe?t=v1.abc.def')).toBe('https://s.example/unsubscribe');
    expect(stripQueryAndHash('https://s.example/shop')).toBe('https://s.example/shop');
  });
});

describe('visitorOptedOut', () => {
  it('honours Do Not Track and Global Privacy Control', () => {
    expect(visitorOptedOut({ doNotTrack: '1' })).toBe(true);
    expect(visitorOptedOut({ globalPrivacyControl: true })).toBe(true);
    expect(visitorOptedOut({ doNotTrack: '0' })).toBe(false);
    expect(visitorOptedOut({ doNotTrack: null })).toBe(false);
    expect(visitorOptedOut({})).toBe(false);
  });
});
