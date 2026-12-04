'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Download, Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { giftTag } from '@/content/enhancements';

const SignaturePad = dynamic(() => import('@/components/kokonutui/signature-pad'), {
  ssr: false,
  loading: () => <div className="h-64 rounded-lg border border-border bg-muted/40" />,
});

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The tag as one self-contained drawing: no fonts or pictures fetched from anywhere. */
export function composeGiftTag(signature: string) {
  const [, width = '320', height = '200'] = signature.match(/viewBox="0 0 (\d+) (\d+)"/) ?? [];
  const nested = signature.replace('<svg ', '<svg x="150" y="190" width="500" height="200" preserveAspectRatio="xMidYMid meet" ');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500" data-signature="${width}x${height}">` +
    '<rect width="800" height="500" fill="#f8f1e2"/>' +
    '<rect x="18" y="18" width="764" height="464" fill="none" stroke="#7c2a1b" stroke-width="3"/>' +
    '<rect x="30" y="30" width="740" height="440" fill="none" stroke="#b8862b" stroke-width="1"/>' +
    '<circle cx="400" cy="68" r="12" fill="none" stroke="#7c2a1b" stroke-width="2"/>' +
    `<text x="400" y="140" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#7c2a1b">${escape(giftTag.line)}</text>` +
    nested +
    '<line x1="220" y1="400" x2="580" y2="400" stroke="#b8862b"/>' +
    `<text x="400" y="440" text-anchor="middle" font-family="Georgia, serif" font-size="19" fill="#4a3426">${escape(giftTag.from)}</text>` +
    '</svg>'
  );
}

/**
 * A tag to print and tie to a present. The signature is drawn and saved in the
 * browser only: no request is made and nothing is stored.
 */
export function GiftTag({ orderNumber }: { orderNumber: string }) {
  const [opened, setOpened] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);

  const download = () => {
    if (!signature) return;
    const url = URL.createObjectURL(new Blob([composeGiftTag(signature)], { type: 'image/svg+xml' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${giftTag.file}-${orderNumber}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <details
      className="group rounded-xl border border-border bg-card"
      onToggle={(e) => {
        if (e.currentTarget.open) setOpened(true);
      }}
    >
      <summary className="flex min-h-[3rem] cursor-pointer items-center gap-3 rounded-xl px-4 py-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Gift className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        {giftTag.summary}
      </summary>
      <div className="border-t border-border p-4">
        <p className="text-sm leading-relaxed text-muted-foreground">{giftTag.lead}</p>
        {opened && <SignaturePad className="mt-4 w-full" label={giftTag.pad} text={giftTag} onChange={setSignature} />}
        <Button type="button" variant="outline" className="mt-4 gap-2" disabled={!signature} onClick={download}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {giftTag.download}
        </Button>
      </div>
    </details>
  );
}
