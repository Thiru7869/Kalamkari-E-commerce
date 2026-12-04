'use client';

import dynamic from 'next/dynamic';
import type { LightboxImage } from '@/components/kokonutui/lightbox-grid';
import { WhenNear } from './when-near';

const LightboxGrid = dynamic(() => import('@/components/kokonutui/lightbox-grid'), { ssr: false });

export function MotifPhotos({ images }: { images: LightboxImage[] }) {
  return (
    // Four or more fill the width from `lg`; two or three stay compact, centred.
    <WhenNear className={`mt-7 min-h-[20rem] w-full max-w-3xl ${images.length >= 4 ? 'lg:max-w-none' : 'lg:mx-auto'}`}>
      <LightboxGrid className="w-full max-w-none" images={images} />
    </WhenNear>
  );
}
