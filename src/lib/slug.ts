/**
 * A URL slug from a name. Dependency-free so a client form can suggest one as
 * the name is typed without pulling the validation library into the browser.
 */
/** Accents folded, everything else collapsed to single hyphens. */
export function suggestSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}
