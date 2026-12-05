import { describe, expect, it } from 'vitest';
import { isSameAddress, type PostalAddress } from './address-match';

const base: PostalAddress = {
  fullName: 'Asha Rao',
  phone: '9876543210',
  line1: '12 Temple Street',
  line2: null,
  city: 'Srikalahasti',
  state: 'Andhra Pradesh',
  postalCode: '517644',
  country: 'India',
};

describe('isSameAddress', () => {
  it('ignores case, spacing, phone punctuation and an empty second line', () => {
    expect(
      isSameAddress(base, { ...base, fullName: ' asha  RAO ', line1: '12  temple street', line2: '', phone: '98765 43210' }),
    ).toBe(true);
  });

  it.each([
    ['fullName', 'Asha R'],
    ['phone', '9876543211'],
    ['line1', '13 Temple Street'],
    ['line2', 'Flat 2'],
    ['city', 'Tirupati'],
    ['state', 'Tamil Nadu'],
    ['postalCode', '517645'],
    ['country', 'Nepal'],
  ] as const)('treats a different %s as a different address', (field, value) => {
    expect(isSameAddress(base, { ...base, [field]: value })).toBe(false);
  });
});
