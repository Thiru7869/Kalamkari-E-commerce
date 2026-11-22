import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * React 19 empties an uncontrolled form once a `<form action={…}>` finishes,
 * validation errors included. A visitor who mistyped one phone number lost the
 * whole checkout address; the same was true of a review, a commission brief and
 * a contact message. Nothing compiled, linted or unit-tested noticed — a browser
 * did. This pins the rule so a new form cannot bring it back.
 *
 * A form with free text, an address or anything costly to retype submits through
 * `useRetainedSubmit` (or `startTransition`) and says `method="post"` so that a
 * submit before hydration cannot fall back to a GET carrying the fields in the URL.
 */

const root = join(process.cwd(), 'src');
const files: string[] = [];
(function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (name.endsWith('.tsx')) files.push(full);
  }
})(root);

const rel = (f: string) => relative(process.cwd(), f).split('\\').join('/');

/**
 * Single-field forms where losing the value costs nothing: the field is one
 * email address, and the success state replaces the form.
 */
const ALLOWED_ACTION_FORMS = new Set([
  'src/components/forms/newsletter-form.tsx',
  'src/components/forms/unsubscribe-form.tsx',
]);

describe('forms that must keep what was typed', () => {
  it('no other form hands its action straight to <form action={…}>', () => {
    const offenders = files
      .filter((f) => /<form[^>]*\baction=\{formAction\}/s.test(readFileSync(f, 'utf8')))
      .map(rel)
      .filter((f) => !ALLOWED_ACTION_FORMS.has(f));
    expect(offenders).toEqual([]);
  });

  it('every form that submits through onSubmit also says method="post"', () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<form\b[^>]*>/gs)) {
        // A search form is a GET by design: its query belongs in the URL.
        if (/role="search"/.test(m[0])) continue;
        if (/onSubmit=\{submit\}/.test(m[0]) && !/method="post"/.test(m[0])) {
          offenders.push(rel(f));
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the shared hook reads FormData from the form and runs the action in a transition', () => {
    const src = readFileSync(join(root, 'components/forms/use-retained-submit.ts'), 'utf8');
    expect(src).toMatch(/preventDefault\(\)/);
    expect(src).toMatch(/new FormData\(event\.currentTarget\)/);
    expect(src).toMatch(/startTransition\(\(\) => formAction\(data\)\)/);
  });
});
