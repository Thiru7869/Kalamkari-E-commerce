import { z } from 'zod';

/**
 * Validation and small conversions for the product admin. Pure — no database,
 * no framework — so every rule is unit-tested and the actions only orchestrate.
 */

/* -------------------------------------------------------------------------- */
/* Money                                                                      */
/* -------------------------------------------------------------------------- */

/** ₹1 crore. Keeps paise inside a 32-bit column with room to spare. */
export const PRICE_MAX_RUPEES = 10_000_000;

/**
 * Whole rupees, as typed on the form, to integer paise.
 *
 * The single place rupees become paise for a product price (CLAUDE.md: money is
 * integer paise everywhere else). Whole rupees only: a hand-painted piece is not
 * priced to the paisa, and refusing "1500.50" is safer than guessing a rounding.
 * Returns `null` for anything that is not a positive whole number in range.
 */
export function rupeesToPaise(input: string | number | null | undefined): number | null {
  const text = String(input ?? '').trim().replace(/,/g, '');
  if (!/^\d{1,8}$/.test(text)) return null;
  const rupees = Number(text);
  if (rupees < 1 || rupees > PRICE_MAX_RUPEES) return null;
  return rupees * 100;
}

/* -------------------------------------------------------------------------- */
/* Slugs                                                                      */
/* -------------------------------------------------------------------------- */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugSchema = z
  .string()
  .trim()
  .min(3, 'Use at least 3 characters')
  .max(80, 'Use at most 80 characters')
  .regex(SLUG, 'Lower-case letters, numbers and single hyphens only');

export { suggestSlug } from '@/lib/slug';

/* -------------------------------------------------------------------------- */
/* Dyes                                                                       */
/* -------------------------------------------------------------------------- */

export type DyeRef = { id: string; slug: string; name: string };

/**
 * Phrases the catalogue has always used that do not begin with the pot they name.
 * Everything else resolves by its leading words ("Madder red, thinned").
 */
const DYE_ALIASES: Record<string, string> = {
  'indigo over yellow (green)': 'green',
};

/**
 * Resolve each line of the dye sentence to one of the eight pots.
 *
 * `Product.naturalDyes` is the sentence a buyer reads and `ProductDye` is the
 * index the colour filter reads; both are written from these same lines, so
 * they cannot disagree. A line that names no pot is an error, never dropped — a
 * piece described as "Madder red, thinned" must still be found under Madder red.
 */
export function resolveDyeLines(
  lines: readonly string[],
  dyes: readonly DyeRef[],
): { ok: true; dyeIds: string[] } | { ok: false; line: string } {
  const bySlug = new Map(dyes.map((d) => [d.slug, d]));
  const byLength = [...dyes].sort((a, b) => b.name.length - a.name.length);
  const ids = new Set<string>();

  for (const line of lines) {
    const lower = line.trim().toLowerCase();
    const alias = DYE_ALIASES[lower];
    const aliased = alias ? bySlug.get(alias) : undefined;
    if (aliased) {
      ids.add(aliased.id);
      continue;
    }
    const hit = byLength.find((d) => {
      const name = d.name.toLowerCase();
      return lower === name || (lower.startsWith(name) && /^[\s,;:(—–-]/.test(lower.slice(name.length)));
    });
    if (!hit) return { ok: false, line };
    ids.add(hit.id);
  }
  return { ok: true, dyeIds: [...ids] };
}

/* -------------------------------------------------------------------------- */
/* The product form                                                           */
/* -------------------------------------------------------------------------- */

export const PRODUCT_STATUSES = ['ACTIVE', 'DRAFT', 'ARCHIVED'] as const;
export const STOCK_MAX = 999;

const optionalText = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters`).optional().or(z.literal(''));

const priceField = (label: string) =>
  z
    .string()
    .trim()
    .refine((v) => rupeesToPaise(v) !== null, `${label} must be a whole number of rupees, 1 or more`)
    .transform((v) => rupeesToPaise(v) as number);

/** Lines of a textarea, trimmed, with blanks dropped. */
export const linesOf = (value: string | undefined): string[] =>
  (value ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

export const productFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Give the piece a name').max(120, 'Use at most 120 characters'),
    slug: slugSchema,
    summary: z.string().trim().min(5, 'Write a one-line hook').max(200, 'Use at most 200 characters'),
    description: z
      .string()
      .trim()
      .min(20, 'Describe the piece in a few sentences')
      .max(6000, 'Use at most 6000 characters'),
    categoryId: z.string().trim().min(1, 'Choose a category'),
    fabricId: z.string().trim().optional().or(z.literal('')),
    price: priceField('Price'),
    compareAtPrice: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => v === undefined || rupeesToPaise(v) !== null, 'Must be a whole number of rupees, 1 or more')
      .transform((v) => (v === undefined ? undefined : (rupeesToPaise(v) as number))),
    stock: z.coerce
      .number({ message: 'Stock must be a number' })
      .int('Stock must be a whole number')
      .min(0, 'Stock cannot be negative')
      .max(STOCK_MAX, `Stock cannot exceed ${STOCK_MAX}`),
    status: z.enum(PRODUCT_STATUSES, { message: 'Choose a visibility' }),
    featured: z.boolean(),
    masterpiece: z.boolean(),
    naturalDyes: z.string().max(1500, 'Use at most 1500 characters').transform(linesOf),
    dimensions: optionalText(120),
    careNotes: optionalText(2000),
    craftDays: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => v === undefined || /^\d{1,3}$/.test(v), 'Whole days, 0 to 999')
      .transform((v) => (v === undefined ? undefined : Number(v))),
    artisan: optionalText(80),
    motifIds: z.array(z.string().min(1)).max(20),
  })
  .superRefine((data, ctx) => {
    if (data.compareAtPrice !== undefined && data.compareAtPrice <= data.price) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice'],
        message: 'The old price must be higher than the price, or leave it empty',
      });
    }
    if (data.naturalDyes.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['naturalDyes'],
        message: 'Name at least one dye, one per line',
      });
    }
  });

export type ProductFormInput = z.output<typeof productFormSchema>;

/** Form data to the shape `productFormSchema` expects. */
export function readProductForm(formData: FormData) {
  const text = (name: string) => {
    const v = formData.get(name);
    return typeof v === 'string' ? v : '';
  };
  return {
    name: text('name'),
    slug: text('slug'),
    summary: text('summary'),
    description: text('description'),
    categoryId: text('categoryId'),
    fabricId: text('fabricId'),
    price: text('price'),
    compareAtPrice: text('compareAtPrice'),
    stock: text('stock') === '' ? Number.NaN : text('stock'),
    status: text('status'),
    featured: formData.get('featured') === 'on',
    masterpiece: formData.get('masterpiece') === 'on',
    naturalDyes: text('naturalDyes'),
    dimensions: text('dimensions'),
    careNotes: text('careNotes'),
    craftDays: text('craftDays'),
    artisan: text('artisan'),
    motifIds: formData.getAll('motifIds').filter((v): v is string => typeof v === 'string'),
  };
}

/** First message per field, keyed by field name. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !out[key]) out[key] = issue.message;
  }
  return out;
}
