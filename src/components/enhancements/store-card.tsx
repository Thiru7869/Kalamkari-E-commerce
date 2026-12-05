'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Copy, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { storeCard } from '@/content/enhancements';
import { site } from '@/content/site';
import { toast } from '@/lib/toast';
import { WhenNear } from './when-near';

const LocationPicker = dynamic(() => import('@/components/kokonutui/location-picker'), { ssr: false });

const lines = [
  site.location.street,
  `${site.location.town}, ${site.location.district}`,
  `${site.location.state} ${site.location.postalCode}, ${site.location.country}`,
];

/**
 * The store as a drawing with its address. Google Maps is reached only when the
 * visitor presses the link; nothing is loaded from it.
 */
export function StoreCard({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText([site.name, ...lines].join('\n'));
      setCopied(true);
      toast.success(storeCard.copied);
    } catch {
      toast.error(storeCard.copyFailed);
    }
  };

  return (
    <WhenNear className={`min-h-[26rem] ${className ?? ''}`}>
      <LocationPicker
        label={site.name}
        place={{ name: site.location.town, river: storeCard.river(site.location.river) }}
        note={storeCard.note}
        recentreLabel={`Back to ${site.location.town}`}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1 gap-2">
            <a href={site.location.mapsUrl} target="_blank" rel="noopener noreferrer">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {storeCard.open}
            </a>
          </Button>
          <Button type="button" variant="outline" className="flex-1 gap-2" onClick={copy}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            {copied ? storeCard.copied : storeCard.copy}
          </Button>
        </div>
      </LocationPicker>
    </WhenNear>
  );
}
