/**
 * Whether two saved addresses are the same one typed again.
 *
 * "Save this address" is ticked by default at checkout, so without this every
 * repeat order added another copy until the address book was full of one line.
 * Case and spacing do not make a new address; any other difference does.
 */
export type PostalAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

const FIELDS = ['fullName', 'line1', 'line2', 'city', 'state', 'postalCode', 'country'] as const;

const text = (value: string | null | undefined) =>
  (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');

const digits = (phone: string) => phone.replace(/\D/g, '');

export function isSameAddress(a: PostalAddress, b: PostalAddress): boolean {
  return digits(a.phone) === digits(b.phone) && FIELDS.every((field) => text(a[field]) === text(b[field]));
}

/** The most addresses one account holds. */
export const MAX_SAVED_ADDRESSES = 12;
