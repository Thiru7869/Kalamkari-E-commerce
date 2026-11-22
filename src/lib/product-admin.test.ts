import { describe, expect, it } from 'vitest';
import {
  PRICE_MAX_RUPEES,
  productFormSchema,
  readProductForm,
  resolveDyeLines,
  rupeesToPaise,
  slugSchema,
  suggestSlug,
} from '@/lib/product-admin';

describe('rupeesToPaise — the only conversion for a product price', () => {
  it('converts whole rupees to integer paise', () => {
    expect(rupeesToPaise('1')).toBe(100);
    expect(rupeesToPaise('18500')).toBe(1_850_000);
    expect(rupeesToPaise(' 2,50,000 ')).toBe(25_000_000);
    expect(rupeesToPaise(PRICE_MAX_RUPEES)).toBe(PRICE_MAX_RUPEES * 100);
  });

  it.each(['', '0', '-5', '12.5', '1e3', 'abc', '₹100', '100000000', '10000001', '0x10'])(
    'rejects %j',
    (input) => {
      expect(rupeesToPaise(input)).toBeNull();
    },
  );

  it('rejects null and undefined', () => {
    expect(rupeesToPaise(null)).toBeNull();
    expect(rupeesToPaise(undefined)).toBeNull();
  });

  it('never returns a non-integer', () => {
    for (const v of ['1', '99', '12345', '9999999']) {
      expect(Number.isInteger(rupeesToPaise(v))).toBe(true);
    }
  });
});

describe('slugs', () => {
  it('accepts well-formed slugs', () => {
    for (const s of ['abc', 'ramayana-saree-2', 'a1b']) {
      expect(slugSchema.safeParse(s).success).toBe(true);
    }
  });

  it.each(['ab', 'Upper', 'double--hyphen', '-lead', 'trail-', 'has space', 'under_score', 'a/b', 'x'.repeat(81)])(
    'rejects %j',
    (s) => {
      expect(slugSchema.safeParse(s).success).toBe(false);
    },
  );

  it('suggests a slug from a name', () => {
    expect(suggestSlug('Rāmāyaṇa Saree — Chanderi!')).toBe('ramayana-saree-chanderi');
    expect(suggestSlug('  --Tree of Life--  ')).toBe('tree-of-life');
    expect(suggestSlug('కలంకారి')).toBe('');
    expect(slugSchema.safeParse(suggestSlug('Peacock & Lotus panel')).success).toBe(true);
  });
});

const dyes = [
  { id: '1', slug: 'kasim-black', name: 'Kasim black' },
  { id: '2', slug: 'madder-red', name: 'Madder red' },
  { id: '3', slug: 'indigo', name: 'Indigo' },
  { id: '4', slug: 'green', name: 'Green' },
  { id: '5', slug: 'myrobalan-yellow', name: 'Myrobalan yellow' },
  { id: '6', slug: 'myrobalan-cream', name: 'Myrobalan cream' },
];

describe('resolveDyeLines — the sentence and the filter index come from the same input', () => {
  it('resolves exact names and names followed by a note', () => {
    expect(resolveDyeLines(['Kasim black', 'Madder red, thinned', 'indigo (second dip)'], dyes)).toEqual({
      ok: true,
      dyeIds: ['1', '2', '3'],
    });
  });

  it('keeps the long name when two begin alike', () => {
    expect(resolveDyeLines(['Myrobalan cream ground'], dyes)).toEqual({ ok: true, dyeIds: ['6'] });
    expect(resolveDyeLines(['Myrobalan yellow'], dyes)).toEqual({ ok: true, dyeIds: ['5'] });
  });

  it('honours the one legacy phrase that does not begin with its pot', () => {
    expect(resolveDyeLines(['Indigo over yellow (green)'], dyes)).toEqual({ ok: true, dyeIds: ['4'] });
  });

  it('de-duplicates two lines for one pot', () => {
    expect(resolveDyeLines(['Madder red', 'Madder red, again'], dyes)).toEqual({ ok: true, dyeIds: ['2'] });
  });

  it('refuses an unrecognised dye and names the line, never dropping it', () => {
    expect(resolveDyeLines(['Madder red', 'Turmeric'], dyes)).toEqual({ ok: false, line: 'Turmeric' });
  });

  it('does not match a pot name that is only the start of another word', () => {
    expect(resolveDyeLines(['Greenish'], dyes)).toEqual({ ok: false, line: 'Greenish' });
  });
});

const valid = () => {
  const f = new FormData();
  const set = (k: string, v: string) => f.set(k, v);
  set('name', 'Ramayana panel');
  set('slug', 'ramayana-panel');
  set('summary', 'A hand-drawn panel of the forest exile.');
  set('description', 'Drawn freehand with a bamboo pen over many weeks.');
  set('categoryId', 'cat1');
  set('price', '48500');
  set('stock', '1');
  set('status', 'DRAFT');
  set('naturalDyes', 'Kasim black\nMadder red');
  f.append('motifIds', 'm1');
  return f;
};

describe('productFormSchema', () => {
  it('accepts a complete form and converts price to paise', () => {
    const parsed = productFormSchema.safeParse(readProductForm(valid()));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.price).toBe(4_850_000);
      expect(parsed.data.naturalDyes).toEqual(['Kasim black', 'Madder red']);
      expect(parsed.data.featured).toBe(false);
      expect(parsed.data.compareAtPrice).toBeUndefined();
    }
  });

  it('reports field-level errors for bad price, stock and slug', () => {
    const f = valid();
    f.set('price', '12.5');
    f.set('stock', '-1');
    f.set('slug', 'Bad Slug');
    const parsed = productFormSchema.safeParse(readProductForm(f));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const keys = parsed.error.issues.map((i) => i.path[0]);
      expect(keys).toEqual(expect.arrayContaining(['price', 'stock', 'slug']));
    }
  });

  it('rejects a missing or non-numeric stock', () => {
    const f = valid();
    f.set('stock', '');
    expect(productFormSchema.safeParse(readProductForm(f)).success).toBe(false);
    f.set('stock', '1.5');
    expect(productFormSchema.safeParse(readProductForm(f)).success).toBe(false);
    f.set('stock', '1000');
    expect(productFormSchema.safeParse(readProductForm(f)).success).toBe(false);
  });

  it('requires the old price to be higher than the price', () => {
    const f = valid();
    f.set('compareAtPrice', '48500');
    expect(productFormSchema.safeParse(readProductForm(f)).success).toBe(false);
    f.set('compareAtPrice', '60000');
    const ok = productFormSchema.safeParse(readProductForm(f));
    expect(ok.success && ok.data.compareAtPrice).toBe(6_000_000);
  });

  it('requires at least one dye line and a known status', () => {
    const f = valid();
    f.set('naturalDyes', '  \n ');
    expect(productFormSchema.safeParse(readProductForm(f)).success).toBe(false);
    const g = valid();
    g.set('status', 'PUBLISHED');
    expect(productFormSchema.safeParse(readProductForm(g)).success).toBe(false);
  });
});
