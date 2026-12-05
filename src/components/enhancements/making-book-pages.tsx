'use client';

import dynamic from 'next/dynamic';
import { makingBook } from '@/content/enhancements';
import { WhenNear } from './when-near';

const PageFlip = dynamic(() => import('@/components/kokonutui/page-flip'), { ssr: false });

export function MakingBookPages({ pages }: { pages: React.ReactNode[] }) {
  return (
    <WhenNear className="flex min-h-[28rem] w-full justify-center">
      <PageFlip pages={pages} labels={makingBook} />
    </WhenNear>
  );
}
