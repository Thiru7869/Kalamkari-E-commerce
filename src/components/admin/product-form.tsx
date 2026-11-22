'use client';

import { useActionState, useState, useTransition } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldError } from '@/components/forms/field-error';
import { createProduct, updateProduct } from '@/app/actions/admin-products';
import { initialFormState, type FormState } from '@/lib/form-state';
import { suggestSlug } from '@/lib/slug';

export type ProductFormValues = {
  name: string;
  slug: string;
  summary: string;
  description: string;
  categoryId: string;
  fabricId: string;
  /** Rupees, as typed. */
  price: string;
  compareAtPrice: string;
  stock: number;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  featured: boolean;
  masterpiece: boolean;
  naturalDyes: string;
  dimensions: string;
  careNotes: string;
  craftDays: string;
  artisan: string;
  motifIds: string[];
};

export const emptyProductValues: ProductFormValues = {
  name: '',
  slug: '',
  summary: '',
  description: '',
  categoryId: '',
  fabricId: '',
  price: '',
  compareAtPrice: '',
  stock: 1,
  status: 'DRAFT',
  featured: false,
  masterpiece: false,
  naturalDyes: '',
  dimensions: '',
  careNotes: '',
  craftDays: '',
  artisan: '',
  motifIds: [],
};

type Option = { id: string; name: string };

const selectClass =
  'mt-1.5 flex h-11 w-full rounded-sm border border-input bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-[invalid=true]:border-destructive';

function SubmitButton({ label, pending }: { label: string; pending: boolean }) {
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? 'Saving…' : label}
    </Button>
  );
}

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {children}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

const describedBy = (id: string, hint: boolean, error?: string) =>
  [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-sm border border-border bg-background p-5 md:p-6">
      <legend className="px-2 font-display text-lg">{title}</legend>
      <div className="mt-2 grid gap-5">{children}</div>
    </fieldset>
  );
}

export function ProductForm({
  mode,
  productId,
  values,
  categories,
  fabrics,
  motifs,
  dyeNames,
  hasImages,
}: {
  mode: 'create' | 'edit';
  productId?: string;
  values: ProductFormValues;
  categories: Option[];
  fabrics: Option[];
  motifs: Option[];
  dyeNames: string[];
  hasImages: boolean;
}) {
  const action =
    mode === 'edit' && productId
      ? (prev: FormState, formData: FormData) => updateProduct(productId, prev, formData)
      : createProduct;
  const [state, formAction] = useActionState(action, initialFormState);
  const [pending, startTransition] = useTransition();
  const errors = state.errors ?? {};

  const [name, setName] = useState(values.name);
  const [slug, setSlug] = useState(values.slug);
  const [slugTouched, setSlugTouched] = useState(mode === 'edit');
  const [motifIds, setMotifIds] = useState(new Set(values.motifIds));

  const err = (key: string) => errors[key];

  return (
    <form
      noValidate
      className="grid gap-6"
      // Submitted through a transition rather than `action={…}`: React 19 resets a form
      // after its action completes, which would empty every field the admin had typed
      // the moment a validation error came back.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {state.status === 'error' && (
        <div role="alert" className="rounded-sm border border-destructive/40 bg-destructive/5 p-4 text-sm">
          {state.message}
        </div>
      )}
      {state.status === 'success' && (
        <div role="status" className="flex items-center gap-2 rounded-sm border border-border bg-background p-4 text-sm">
          <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
          {state.message}
        </div>
      )}

      {/* The stock this form was opened with, so a sale made meanwhile is not overwritten. */}
      {mode === 'edit' && <input type="hidden" name="expectedStock" value={values.stock} />}

      <Section title="The piece">
        <Field id="p-name" label="Name" required error={err('name')}>
          <Input
            id="p-name"
            name="name"
            value={name}
            maxLength={120}
            className="mt-1.5"
            aria-invalid={Boolean(err('name'))}
            aria-describedby={describedBy('p-name', false, err('name'))}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(suggestSlug(e.target.value));
            }}
          />
        </Field>

        <Field
          id="p-slug"
          label="Web address"
          required
          hint={
            mode === 'edit'
              ? 'Fixed once a piece exists, because every link to it uses it.'
              : 'Lower-case letters, numbers and hyphens. It cannot be changed later.'
          }
          error={err('slug')}
        >
          <div className="mt-1.5 flex items-center gap-2">
            <span className="shrink-0 text-sm text-muted-foreground">/product/</span>
            <Input
              id="p-slug"
              name="slug"
              value={slug}
              readOnly={mode === 'edit'}
              maxLength={80}
              aria-invalid={Boolean(err('slug'))}
              aria-describedby={describedBy('p-slug', true, err('slug'))}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
            />
          </div>
        </Field>

        <Field id="p-summary" label="One-line hook" required hint="Shown on cards and in search results." error={err('summary')}>
          <Input
            id="p-summary"
            name="summary"
            defaultValue={values.summary}
            maxLength={200}
            className="mt-1.5"
            aria-invalid={Boolean(err('summary'))}
            aria-describedby={describedBy('p-summary', true, err('summary'))}
          />
        </Field>

        <Field
          id="p-description"
          label="Description"
          required
          hint="What is drawn, how it was made, and who made it. Only what is true of this piece."
          error={err('description')}
        >
          <Textarea
            id="p-description"
            name="description"
            defaultValue={values.description}
            rows={7}
            maxLength={6000}
            className="mt-1.5"
            aria-invalid={Boolean(err('description'))}
            aria-describedby={describedBy('p-description', true, err('description'))}
          />
        </Field>
      </Section>

      <Section title="Where it belongs">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="p-category" label="Category" required error={err('categoryId')}>
            <select
              id="p-category"
              name="categoryId"
              defaultValue={values.categoryId}
              className={selectClass}
              aria-invalid={Boolean(err('categoryId'))}
              aria-describedby={describedBy('p-category', false, err('categoryId'))}
            >
              <option value="">Choose…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>

          <Field id="p-fabric" label="Cloth" error={err('fabricId')}>
            <select
              id="p-fabric"
              name="fabricId"
              defaultValue={values.fabricId}
              className={selectClass}
              aria-invalid={Boolean(err('fabricId'))}
              aria-describedby={describedBy('p-fabric', false, err('fabricId'))}
            >
              <option value="">Not stated</option>
              {fabrics.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Motifs</legend>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {motifs.map((m) => (
              <li key={m.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2 hover:bg-foreground/[0.04]">
                  <Checkbox
                    name="motifIds"
                    value={m.id}
                    checked={motifIds.has(m.id)}
                    onCheckedChange={(checked) =>
                      setMotifIds((prev) => {
                        const next = new Set(prev);
                        if (checked) next.add(m.id);
                        else next.delete(m.id);
                        return next;
                      })
                    }
                  />
                  <span className="text-sm">{m.name}</span>
                </label>
              </li>
            ))}
          </ul>
          <FieldError id="p-motifs-error" message={err('motifIds')} />
        </fieldset>
      </Section>

      <Section title="Price and availability">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="p-price" label="Price (₹)" required hint="Whole rupees." error={err('price')}>
            <Input
              id="p-price"
              name="price"
              inputMode="numeric"
              defaultValue={values.price}
              className="mt-1.5"
              aria-invalid={Boolean(err('price'))}
              aria-describedby={describedBy('p-price', true, err('price'))}
            />
          </Field>
          <Field id="p-compare" label="Old price (₹)" hint="Optional. Shown struck through." error={err('compareAtPrice')}>
            <Input
              id="p-compare"
              name="compareAtPrice"
              inputMode="numeric"
              defaultValue={values.compareAtPrice}
              className="mt-1.5"
              aria-invalid={Boolean(err('compareAtPrice'))}
              aria-describedby={describedBy('p-compare', true, err('compareAtPrice'))}
            />
          </Field>
          <Field id="p-stock" label="In stock" required hint="Most pieces are one of one." error={err('stock')}>
            <Input
              id="p-stock"
              name="stock"
              type="number"
              min={0}
              max={999}
              defaultValue={values.stock}
              className="mt-1.5"
              aria-invalid={Boolean(err('stock'))}
              aria-describedby={describedBy('p-stock', true, err('stock'))}
            />
          </Field>
        </div>

        {mode === 'create' ? (
          <>
            <input type="hidden" name="status" value="DRAFT" />
            <p className="text-sm text-muted-foreground">
              It is saved as a draft. Add photographs on the next screen, then make it live.
            </p>
            <FieldError id="p-status-error" message={err('status')} />
          </>
        ) : (
          <Field
            id="p-status"
            label="Visibility"
            hint={hasImages ? 'Live pieces appear in the shop. Archived pieces are kept but hidden.' : 'Add a photograph before making it live.'}
            error={err('status')}
          >
            <select
              id="p-status"
              name="status"
              defaultValue={values.status}
              className={selectClass}
              aria-invalid={Boolean(err('status'))}
              aria-describedby={describedBy('p-status', true, err('status'))}
            >
              <option value="DRAFT">Draft — hidden</option>
              <option value="ACTIVE">Live — in the shop</option>
              <option value="ARCHIVED">Archived — hidden</option>
            </select>
          </Field>
        )}
      </Section>

      <Section title="Colours">
        <Field
          id="p-dyes"
          label="Dyes used"
          required
          hint={`One per line. Start each line with one of the eight: ${dyeNames.join(', ')}. Anything after the name is kept as written, for example “Madder red, thinned”.`}
          error={err('naturalDyes')}
        >
          <Textarea
            id="p-dyes"
            name="naturalDyes"
            defaultValue={values.naturalDyes}
            rows={5}
            maxLength={1500}
            className="mt-1.5"
            aria-invalid={Boolean(err('naturalDyes'))}
            aria-describedby={describedBy('p-dyes', true, err('naturalDyes'))}
          />
        </Field>
      </Section>

      <Section title="Details">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="p-dimensions" label="Dimensions" hint="For example “6.3 m with blouse piece”." error={err('dimensions')}>
            <Input
              id="p-dimensions"
              name="dimensions"
              defaultValue={values.dimensions}
              maxLength={120}
              className="mt-1.5"
              aria-describedby={describedBy('p-dimensions', true, err('dimensions'))}
            />
          </Field>
          <Field id="p-artisan" label="Named artist" hint="Only if the piece is attributable." error={err('artisan')}>
            <Input
              id="p-artisan"
              name="artisan"
              defaultValue={values.artisan}
              maxLength={80}
              className="mt-1.5"
              aria-describedby={describedBy('p-artisan', true, err('artisan'))}
            />
          </Field>
          <Field id="p-days" label="Days of hand-work" hint="Whole days. Leave empty if not recorded." error={err('craftDays')}>
            <Input
              id="p-days"
              name="craftDays"
              inputMode="numeric"
              defaultValue={values.craftDays}
              className="mt-1.5"
              aria-describedby={describedBy('p-days', true, err('craftDays'))}
            />
          </Field>
        </div>
        <Field id="p-care" label="Care notes" hint="One instruction per line." error={err('careNotes')}>
          <Textarea
            id="p-care"
            name="careNotes"
            defaultValue={values.careNotes}
            rows={4}
            maxLength={2000}
            className="mt-1.5"
            aria-describedby={describedBy('p-care', true, err('careNotes'))}
          />
        </Field>

        <div className="grid gap-1 sm:grid-cols-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2 hover:bg-foreground/[0.04]">
            <Checkbox name="featured" defaultChecked={values.featured} />
            <span className="text-sm">Featured on the shop</span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2 hover:bg-foreground/[0.04]">
            <Checkbox name="masterpiece" defaultChecked={values.masterpiece} />
            <span className="text-sm">Signed piece</span>
          </label>
        </div>
      </Section>

      <div>
        <SubmitButton pending={pending} label={mode === 'create' ? 'Create as draft' : 'Save changes'} />
      </div>
    </form>
  );
}
