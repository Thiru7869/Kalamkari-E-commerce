'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/lib/toast';
import { setProductStatus, setProductStock } from '@/app/actions/admin';

/**
 * Inline stock / visibility editing. Split by `field` so each table cell owns
 * exactly one control and there is no shared form spanning the row.
 */
export function ProductAdminRow({
  productId,
  stock,
  status,
  field,
}: {
  productId: string;
  stock: number;
  status: string;
  field: 'stock' | 'status';
}) {
  // `known` is the latest figure read from the database, and what a save is checked
  // against. `value` is what the field shows. Both follow the page's figure whenever
  // it changes, so a refreshed row never keeps a number the database no longer holds.
  const [row, setRow] = useState({ from: stock, known: stock, value: String(stock) });
  if (row.from !== stock) setRow({ from: stock, known: stock, value: String(stock) });
  const show = (known: number) => setRow((r) => ({ ...r, known, value: String(known) }));
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  // These save on blur and on change, which needs script. Until it has taken over,
  // a figure typed here would sit in the box looking saved and never be sent.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  if (field === 'stock') {
    const commit = () => {
      const parsed = Number(row.value);
      if (!Number.isInteger(parsed) || parsed < 0) {
        show(row.known);
        toast.error('Stock must be a whole number, 0 or more.');
        return;
      }
      if (parsed === row.known) return;

      startTransition(async () => {
        const result = await setProductStock(productId, parsed, row.known);
        if (!result.ok) {
          show(result.currentStock ?? row.known);
          toast.error(result.error);
          // Somebody else changed it: read the rest of the table again too.
          if (result.currentStock !== undefined) router.refresh();
          return;
        }
        show(parsed);
        toast.success(result.message);
        router.refresh();
      });
    };

    return (
      <>
        <label htmlFor={`stock-${productId}`} className="sr-only">
          Stock
        </label>
        <input
          id={`stock-${productId}`}
          type="number"
          min={0}
          max={999}
          value={row.value}
          disabled={!ready || pending}
          onChange={(e) => {
            const { value } = e.target;
            setRow((r) => ({ ...r, value }));
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          className="tabular h-9 w-16 rounded-sm border border-input bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </>
    );
  }

  return (
    <>
      <label htmlFor={`status-${productId}`} className="sr-only">
        Visibility
      </label>
      <select
        id={`status-${productId}`}
        value={status}
        disabled={!ready || pending}
        onChange={(e) => {
          const next = e.target.value;
          startTransition(async () => {
            const result = await setProductStatus(productId, next);
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success(result.message);
            router.refresh();
          });
        }}
        className="h-9 rounded-sm border border-input bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="ACTIVE">Live</option>
        <option value="DRAFT">Draft</option>
        <option value="ARCHIVED">Archived</option>
      </select>
    </>
  );
}
