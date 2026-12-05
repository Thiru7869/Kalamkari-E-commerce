'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, X } from 'lucide-react';
import { LakshmiMark } from '@/components/assistant/lakshmi-mark';
import { ScrollRod } from '@/components/ui/scroll-rod';
import { siteIntro } from '@/content/home';
import { INTRO_SEEN_KEY } from '@/lib/intro-frequency';

/** Pages where somebody is in the middle of paying, tracking or running the store. */
const QUIET = /^\/(admin|checkout|order|track)/;

/** The curtain is gone by now (7.2s wait and 1.1s lift, in globals.css). */
const CURTAIN_MS = 8300;
/** How long the welcome stays if nobody touches it. */
const WELCOME_MS = 18000;

/**
 * The opening: a drawn curtain of about eight seconds, then one small welcome message (the
 * owner's request, 2026-12-03). Shown on a first visit and again only after a long absence
 * (`lib/intro-frequency.ts`).
 *
 * The curtain is server-rendered and lifted by CSS alone, so it leaves even
 * without JavaScript; a click or Escape lifts it at once. It is not shown under
 * reduced motion. The welcome never takes focus, covers a corner only, and
 * closes itself. `data-intro="off"` (set before paint in the root layout) turns
 * both off for a returning visitor and for the browser tests, which store `svl_intro_off`.
 */
export function SiteIntro() {
  const pathname = usePathname();
  // Decided by the page that was loaded; later navigation never brings it back.
  const [quiet] = useState(() => QUIET.test(pathname));
  const [curtain, setCurtain] = useState(true);
  const [welcome, setWelcome] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (quiet || document.documentElement.dataset.intro === 'off') return;
    try {
      localStorage.setItem(INTRO_SEEN_KEY, String(Date.now()));
    } catch {
      // Storage blocked: the opening shows again next time.
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(
      () => {
        setCurtain(false);
        setWelcome(true);
      },
      still ? 600 : CURTAIN_MS,
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setCurtain(false);
      setWelcome(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    };
  }, [quiet]);

  useEffect(() => {
    if (!welcome || held) return;
    const timer = setTimeout(() => setWelcome(false), WELCOME_MS);
    return () => clearTimeout(timer);
  }, [welcome, held]);

  if (quiet) return null;

  return (
    <>
      {curtain && (
        <div
          aria-hidden="true"
          onClick={() => {
            setCurtain(false);
            setWelcome(true);
          }}
          className="site-intro fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#6E2417_0%,#3A100B_55%,#160806_100%)] px-6 text-center text-parchment-50"
        >
          {/* A double gold frame, as on a painted cloth, with a diamond at each corner. */}
          <span className="intro-frame pointer-events-none absolute inset-4 border border-brass-400/50 sm:inset-8">
            <span className="absolute inset-1.5 border border-brass-400/25" />
            {['-left-1 -top-1', '-right-1 -top-1', '-bottom-1 -left-1', '-bottom-1 -right-1'].map((at) => (
              <span key={at} className={`absolute h-2 w-2 rotate-45 bg-brass-200 ${at}`} />
            ))}
          </span>
          <div className="intro-stage relative">
            <span className="intro-glow pointer-events-none absolute left-1/2 top-0 -ml-40 -mt-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgb(233_199_123/0.22)_0%,transparent_65%)]" />
            {/* A lotus drawn in one pen line: made for the site, not a traditional motif. */}
            <svg viewBox="0 0 200 120" className="relative mx-auto w-44 sm:w-60" fill="none" stroke="#E9C77B" strokeWidth="1.8" strokeLinecap="round">
              {[
                'M100 96C78 80 76 46 100 16c24 30 22 64 0 80Z',
                'M100 96C70 94 48 72 46 40c28 4 50 26 54 56Z',
                'M100 96c30-2 52-24 54-56-28 4-50 26-54 56Z',
                'M100 96C74 108 36 100 18 72c30-8 64 2 82 24Z',
                'M100 96c26 12 64 4 82-24-30-8-64 2-82 24Z',
                'M30 112c46-10 94-10 140 0',
              ].map((d, i) => (
                <path key={d} d={d} pathLength={1} fill="#E9C77B" className="intro-draw" style={{ animationDelay: `${i * 0.38}s, ${3.9 + i * 0.12}s` }} />
              ))}
            </svg>
            <p className="intro-title relative mt-8 text-balance font-display text-2xl sm:text-4xl lg:text-5xl">{siteIntro.name}</p>
            <span className="intro-rule mx-auto mt-5 flex w-64 items-center gap-2 text-brass-200">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-current" />
              <span className="h-1.5 w-1.5 rotate-45 bg-current" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-current" />
            </span>
            <p className="intro-line mt-5 text-xs uppercase tracking-[0.32em] text-brass-200 sm:text-sm">{siteIntro.line}</p>
          </div>
          <span className="intro-skip absolute inset-x-0 bottom-24 mx-auto block h-px w-40 overflow-hidden bg-parchment-50/20 sm:bottom-28">
            <span className="intro-progress block h-full bg-brass-200" />
          </span>
          <p className="intro-skip absolute inset-x-0 bottom-14 text-xs tracking-[0.18em] sm:bottom-16 text-parchment-50/80">{siteIntro.skip}</p>
        </div>
      )}

      {welcome && (
        <aside
          aria-label="Welcome"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          // Bottom left on every screen (the owner's choice), clear of the chat button and, on a
          // phone, of the tab bar. Larger from md.
          className="site-welcome fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-6 z-40 w-[min(20rem,calc(100vw-7.5rem))] text-center text-parchment-900 drop-shadow-[0_24px_28px_rgba(40,22,6,0.45)] md:bottom-6 md:left-8 md:w-[24rem]"
        >
          {/* A hanging scroll: it unrolls downwards, the lower rod travelling with the paper.
              Old paper in both themes, so its colours are fixed. */}
          <ScrollRod />
          <div className="relative -mt-1">
            <div className="welcome-paper bg-[radial-gradient(ellipse_at_center,#FCF3DA_35%,#EFDCAC_75%,#CDAA68_100%)] p-2.5 shadow-[inset_0_0_34px_rgba(110,68,22,0.45)]">
              <div className="relative border-[3px] border-double border-brass-800/70 px-4 pb-2 pt-5 md:px-5 md:pb-3 md:pt-6">
                {['left-1 top-1', 'right-1 top-1', 'bottom-1 left-1', 'bottom-1 right-1'].map((corner) => (
                  <span key={corner} aria-hidden="true" className={`absolute ${corner} h-1.5 w-1.5 rotate-45 bg-brass-800`} />
                ))}
                <span className="welcome-item relative mx-auto block h-16 w-16 md:h-20 md:w-20" style={{ '--i': 0 } as React.CSSProperties}>
                  <span aria-hidden="true" className="welcome-ring absolute -inset-2 rounded-full border border-dashed border-brass-800/70" />
                  <span className="relative block h-full w-full overflow-hidden rounded-full ring-2 ring-brass-800">
                    <LakshmiMark className="h-full w-full" />
                  </span>
                </span>
                <p className="welcome-item mt-4 text-[0.6875rem] font-semibold uppercase tracking-[0.3em] text-wood-800 md:text-xs" style={{ '--i': 1 } as React.CSSProperties}>
                  {siteIntro.welcome.eyebrow}
                </p>
                <p className="welcome-item mt-1.5 text-balance font-display text-[1.375rem] font-semibold leading-snug text-chay-700 md:text-[1.75rem]" style={{ '--i': 2 } as React.CSSProperties}>
                  {siteIntro.welcome.title}
                </p>
                <p aria-hidden="true" className="welcome-item mt-1.5 flex items-center justify-center gap-2 text-brass-800" style={{ '--i': 3 } as React.CSSProperties}>
                  <span className="h-px w-12 bg-gradient-to-r from-transparent to-current" />
                  <span className="text-xs">&#10022;</span>
                  <span className="h-px w-12 bg-gradient-to-l from-transparent to-current" />
                </p>
                <p className="welcome-item mx-auto mt-1.5 max-w-[15rem] text-balance text-sm leading-relaxed md:max-w-[18rem] md:text-base" style={{ '--i': 4 } as React.CSSProperties}>
                  {siteIntro.welcome.body}
                </p>
                <div className="welcome-item mt-3 flex flex-col items-center" style={{ '--i': 5 } as React.CSSProperties}>
                  <Link
                    href={siteIntro.welcome.cta.href}
                    onClick={() => setWelcome(false)}
                    className="group/cta inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-btn border border-brass-200 bg-wood-800 px-3 font-display text-sm tracking-[0.04em] md:min-h-[3rem] md:text-base text-parchment-50 shadow-[0_0_0_2px_#5A2A12] transition-colors hover:bg-chay-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wood-800"
                  >
                    {siteIntro.welcome.cta.label}
                    <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform motion-safe:group-hover/cta:translate-x-0.5" />
                  </Link>
                  <Link
                    href={siteIntro.welcome.secondary.href}
                    onClick={() => setWelcome(false)}
                    className="mt-1 inline-flex min-h-[2.75rem] items-center px-3 text-sm font-semibold underline-offset-4 md:text-base hover:text-chay-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-wood-800"
                  >
                    {siteIntro.welcome.secondary.label}
                  </Link>
                </div>
              </div>
            </div>
            <div className="welcome-rod pointer-events-none absolute inset-x-0 top-0 flex h-[calc(100%+0.5rem)] flex-col justify-end">
              <ScrollRod />
            </div>
          </div>
          {/* The close button is the wax seal. */}
          <button
            type="button"
            onClick={() => setWelcome(false)}
            className="group/close absolute -right-4 -top-4 z-20 grid h-11 w-11 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-wood-800"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-chay-700 text-parchment-50 shadow-[0_4px_10px_rgba(0,0,0,0.4),inset_0_0_0_3px_rgba(0,0,0,0.18),inset_0_3px_6px_rgba(255,255,255,0.3)] group-hover/close:bg-chay-800">
              <X aria-hidden="true" className="h-4 w-4" />
            </span>
            <span className="sr-only">Close the welcome message</span>
          </button>
        </aside>
      )}
    </>
  );
}
