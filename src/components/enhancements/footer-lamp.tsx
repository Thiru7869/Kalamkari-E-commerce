'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { withoutTransitions } from '@/components/layout/theme-toggle';
import { lamp } from '@/content/enhancements';
import { WhenNear } from './when-near';

const PullCord = dynamic(() => import('@/components/kokonutui/pull-cord'), { ssr: false });

/** The theme switch again, as a lamp in the footer: lit is the light theme. */
export function FooterLamp({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className={className}>
      <WhenNear className="min-h-[18.75rem]">
        {mounted && (
          <PullCord
            label={lamp.label}
            states={lamp}
            checked={resolvedTheme !== 'dark'}
            onCheckedChange={(lit) => withoutTransitions(() => setTheme(lit ? 'light' : 'dark'))}
          />
        )}
      </WhenNear>
    </div>
  );
}
