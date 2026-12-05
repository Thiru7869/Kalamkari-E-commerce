import { describe, expect, it } from 'vitest';
import { INTRO_OFF_KEY, INTRO_REPEAT_DAYS, INTRO_SEEN_KEY, introBootScript } from './intro-frequency';

const DAY = 24 * 60 * 60 * 1000;

/** Run the pre-paint script against a stand-in browser; true when the opening is turned off. */
function turnedOff(stored: Record<string, string>, storageThrows = false) {
  const dataset: Record<string, string> = {};
  const localStorage = {
    getItem: (key: string) => {
      if (storageThrows) throw new Error('blocked');
      return stored[key] ?? null;
    },
  };
  new Function('localStorage', 'document', introBootScript)(localStorage, { documentElement: { dataset } });
  return dataset.intro === 'off';
}

describe('how often the opening is shown', () => {
  it('writes out the same keys and interval as the constants', () => {
    expect(introBootScript).toContain(`getItem('${INTRO_SEEN_KEY}')`);
    expect(introBootScript).toContain(`getItem('${INTRO_OFF_KEY}')`);
    expect(introBootScript).toContain(`<${INTRO_REPEAT_DAYS * DAY})`);
  });

  it('shows to a first-time visitor', () => {
    expect(turnedOff({})).toBe(false);
  });

  it('stays away from somebody who saw it recently', () => {
    expect(turnedOff({ [INTRO_SEEN_KEY]: String(Date.now() - DAY) })).toBe(true);
  });

  it('shows again after a long absence', () => {
    expect(turnedOff({ [INTRO_SEEN_KEY]: String(Date.now() - (INTRO_REPEAT_DAYS + 1) * DAY) })).toBe(false);
  });

  it('is off when the tests and audits ask for it', () => {
    expect(turnedOff({ [INTRO_OFF_KEY]: '1' })).toBe(true);
  });

  it('ignores a value it cannot read, and survives blocked storage', () => {
    expect(turnedOff({ [INTRO_SEEN_KEY]: 'yesterday' })).toBe(false);
    expect(turnedOff({}, true)).toBe(false);
  });
});
