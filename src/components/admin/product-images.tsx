'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Star, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/lib/toast';
import {
  moveProductImageAction,
  removeProductImageAction,
  saveProductImageAlt,
} from '@/app/actions/admin-products';
import { PRODUCT_IMAGE_LIMITS } from '@/lib/product-images';

export type ImageItem = {
  url: string;
  /** Set for a stored photograph; absent for a legacy `/images/...` path. */
  id?: string;
  alt: string;
  size?: number;
  width?: number | null;
  height?: number | null;
};

const MB = 1024 * 1024;

export function ProductImages({ productId, items }: { productId: string; items: ImageItem[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [alts, setAlts] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.filter((i) => i.id).map((i) => [i.id as string, i.alt])),
  );

  const room = PRODUCT_IMAGE_LIMITS.maxPerProduct - items.length;

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const chosen = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > chosen.length) {
      toast.error(`Only ${Math.max(room, 0)} more can be added to this piece.`);
    }
    for (const file of chosen) {
      if (file.size > PRODUCT_IMAGE_LIMITS.maxBytes) {
        toast.error(`${file.name} is over ${PRODUCT_IMAGE_LIMITS.maxBytes / MB} MB. Resize it and try again.`);
        continue;
      }
      setUploading(file.name);
      const body = new FormData();
      body.set('file', file);
      try {
        const response = await fetch(`/admin/products/${productId}/images`, { method: 'POST', body });
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) {
          toast.error(`${file.name}: ${result.error ?? 'Upload failed.'}`);
          if (response.status === 403) break;
        }
      } catch {
        toast.error(`${file.name}: the upload did not reach the server.`);
      }
    }
    setUploading(null);
    if (fileRef.current) fileRef.current.value = '';
    router.refresh();
  };

  const run = (work: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) =>
    startTransition(async () => {
      const result = await work();
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.error);
      }
      setConfirming(null);
    });

  return (
    <section aria-labelledby="photos-heading" className="rounded-sm border border-border bg-background p-5 md:p-6">
      <h2 id="photos-heading" className="font-display text-lg">
        Photographs
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        JPEG, PNG or WebP, up to {PRODUCT_IMAGE_LIMITS.maxBytes / MB} MB each, at most{' '}
        {PRODUCT_IMAGE_LIMITS.maxPerProduct} per piece. The first one is the picture on cards and in search. Describe
        what each shows for people who cannot see it; leave it empty to use the standard wording.
      </p>

      {items.length === 0 ? (
        <p className="mt-4 rounded-sm border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No photographs yet. A piece cannot go live without one.
        </p>
      ) : (
        <ol className="mt-5 grid gap-4">
          {items.map((item, index) => {
            const label = `photograph ${index + 1}`;
            const confirm = confirming === item.url;
            return (
              <li key={item.url} className="grid gap-4 rounded-sm border border-border/70 p-3 sm:grid-cols-[7rem_1fr]">
                <div className="relative aspect-[3/4] w-28 overflow-hidden rounded-sm bg-cotton-300">
                  {/* Admin preview of a stored or legacy file; nothing for the optimiser to do. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt={item.alt || `Photograph ${index + 1}`} className="h-full w-full object-cover" />
                </div>

                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-3 text-sm">
                    <span className="font-medium">{index === 0 ? 'Primary photograph' : `Photograph ${index + 1}`}</span>
                    <span className="text-muted-foreground">
                      {item.id
                        ? `${item.width ?? '?'} × ${item.height ?? '?'} px · ${Math.round((item.size ?? 0) / 1024)} kB`
                        : 'Original catalogue image'}
                    </span>
                  </p>

                  {item.id ? (
                    <form
                      className="mt-2 flex flex-col gap-2 sm:flex-row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(() => saveProductImageAlt(productId, item.id as string, alts[item.id as string] ?? ''));
                      }}
                    >
                      <label htmlFor={`alt-${item.id}`} className="sr-only">
                        Description of {label}
                      </label>
                      <Input
                        id={`alt-${item.id}`}
                        value={alts[item.id] ?? ''}
                        maxLength={PRODUCT_IMAGE_LIMITS.maxAltLength}
                        placeholder="What this photograph shows"
                        onChange={(e) => setAlts((prev) => ({ ...prev, [item.id as string]: e.target.value }))}
                      />
                      <Button type="submit" variant="outline" disabled={pending}>
                        Save description
                      </Button>
                    </form>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Its description is the standard wording. Upload a replacement to write your own.
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={pending || index === 0}
                      aria-label={`Move ${label} earlier`}
                      onClick={() => run(() => moveProductImageAction(productId, item.url, 'up'))}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={pending || index === items.length - 1}
                      aria-label={`Move ${label} later`}
                      onClick={() => run(() => moveProductImageAction(productId, item.url, 'down'))}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending || index === 0}
                      onClick={() => run(() => moveProductImageAction(productId, item.url, 'first'))}
                    >
                      <Star aria-hidden="true" /> Make primary
                    </Button>
                    {confirm ? (
                      <>
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={pending}
                          onClick={() => run(() => removeProductImageAction(productId, item.url))}
                        >
                          Remove {label}
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setConfirming(null)}>
                          Keep it
                        </Button>
                      </>
                    ) : (
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => setConfirming(item.url)}>
                        <Trash2 aria-hidden="true" /> Remove
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-5">
        <label htmlFor="photo-upload" className="sr-only">
          Add photographs
        </label>
        <input
          ref={fileRef}
          id="photo-upload"
          type="file"
          multiple
          accept={PRODUCT_IMAGE_LIMITS.acceptAttribute}
          className="sr-only"
          disabled={room <= 0 || uploading !== null}
          onChange={(e) => void upload(e.target.files)}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={room <= 0 || uploading !== null}
          onClick={() => fileRef.current?.click()}
        >
          <Upload aria-hidden="true" />
          {uploading ? `Uploading ${uploading}…` : room <= 0 ? 'Photograph limit reached' : 'Add photographs'}
        </Button>
        <p role="status" className="sr-only">
          {uploading ? `Uploading ${uploading}` : ''}
        </p>
      </div>
    </section>
  );
}
