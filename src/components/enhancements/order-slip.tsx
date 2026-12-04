'use client';

import dynamic from 'next/dynamic';
import type { ReceiptPrinterProps } from '@/components/kokonutui/receipt-printer';
import { orderSlip } from '@/content/enhancements';
import { WhenNear } from './when-near';

const ReceiptPrinter = dynamic(() => import('@/components/kokonutui/receipt-printer'), { ssr: false });

/** The order, printed. Every figure arrives formatted from the stored order. */
export function OrderSlip(props: Omit<ReceiptPrinterProps, 'labels' | 'merchant' | 'className'>) {
  return (
    <WhenNear className="flex justify-center empty:min-h-[26.5rem]">
      <ReceiptPrinter {...props} merchant={orderSlip.merchant} labels={{ ...orderSlip, order: orderSlip.orderWord }} />
    </WhenNear>
  );
}
