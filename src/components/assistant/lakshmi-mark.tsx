'use client';

import { useId } from 'react';

/**
 * Lakshmi, the store assistant: a small drawn portrait with jasmine in the
 * hair and a red saree with a gold border. With `badge`, a speech bubble sits
 * on its shoulder. A drawing made for the site; it pictures the assistant, not
 * a member of the family and not the goddess.
 */
export function LakshmiMark({ className, badge = false }: { className?: string; badge?: boolean }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} overflow="visible" aria-hidden="true">
      <clipPath id={clip}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill="#F8E9C4" />
        {/* Hair behind, then saree, neck and face. */}
        <path d="M32 8C20 8 13.5 16.5 13.5 28c0 7 .5 10-2 15-1.2 2.4-3 4-3 4h47s-1.8-1.6-3-4c-2.5-5-2-8-2-15C50.5 16.5 44 8 32 8Z" fill="#241A14" />
        <path d="M7 66c1-12.5 11-18 25-18s24 5.5 25 18Z" fill="#8E2F22" />
        <path d="M20 50.5 41 66" stroke="#D9A93E" strokeWidth="3.5" fill="none" />
        <path d="M27.5 39h9v9.500q-4.5 4-9 0Z" fill="#C88D62" />
        <ellipse cx="32" cy="29" rx="11.5" ry="13.5" fill="#DDA878" />
        <path d="M20 29C19.5 17 25 12 32 12s12.5 5 12 17c-6-2-10-6-12-10.5C30 23 26 27 20 29Z" fill="#241A14" />
        <circle cx="32" cy="23.5" r="1.6" fill="#8E2F22" />
        <path d="M25.5 30q2.2 1.8 4.4 0M34.1 30q2.2 1.8 4.4 0" stroke="#241A14" strokeWidth="1.3" strokeLinecap="round" fill="none" />
        <path d="M28.5 35.5q3.5 3 7 0" stroke="#8E2F22" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <circle cx="20.3" cy="35.5" r="1.9" fill="#D9A93E" />
        <circle cx="43.7" cy="35.5" r="1.9" fill="#D9A93E" />
        <path d="M26.5 47q5.5 6 11 0" stroke="#D9A93E" strokeWidth="1.6" fill="none" />
        {/* Jasmine. */}
        {[
          [20.5, 16.5],
          [17.2, 20.4],
          [15.6, 25.2],
          [15.2, 30.4],
        ].map(([x, y]) => (
          <circle key={y} cx={x} cy={y} r="2.5" fill="#FFFDF4" stroke="#D9A93E" strokeWidth="0.7" />
        ))}
      </g>
      {badge && (
        <g>
          <path
            d="M47 -6h15a8 8 0 0 1 8 8v3a8 8 0 0 1-8 8h-8l-7.5 6 .8-6.400A8 8 0 0 1 39 5V2a8 8 0 0 1 8-8Z"
            fill="#E9C77B"
            stroke="#5C1A12"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {[47.5, 54.5, 61.5].map((x) => (
            <circle key={x} cx={x} cy="3.5" r="2.3" fill="#5C1A12" />
          ))}
        </g>
      )}
    </svg>
  );
}
