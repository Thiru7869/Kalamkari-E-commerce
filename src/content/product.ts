import { Paintbrush, RotateCcw, ShieldCheck, Truck, type LucideIcon } from 'lucide-react';
import { site } from './site';
import { formatPrice } from '@/lib/utils';

/**
 * The rows under the buy button. Read from `site`, so they cannot disagree with
 * /shipping or the footer.
 */
export const buyBox = {
  shipsFrom: site.location.town,
  soldBy: site.name,
} as const;

/** The four assurances in the icon row under a piece's name. */
export function trustRow(): { icon: LucideIcon; label: string }[] {
  return [
    { icon: RotateCcw, label: `${site.shipping.returnWindowDays}-day returns` },
    { icon: Truck, label: `Free delivery over ${formatPrice(site.shipping.freeAbove)}` },
    { icon: ShieldCheck, label: 'Secure payment' },
    { icon: Paintbrush, label: 'Hand-painted' },
  ];
}
