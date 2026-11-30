'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, ArrowUpRight, Info, Maximize2, MessageCircle, Minimize2, Square, X } from 'lucide-react';
import {
  assistantIdentity,
  bookingActions,
  bookingIntent,
  starterPrompts,
} from '@/content/assistant';
import { site } from '@/content/site';
import { cn } from '@/lib/utils';

/**
 * The store assistant.
 *
 * Design intent: it should read like being handed to someone at a counter, not
 * like a support widget. So — a bamboo-nib mark rather than a speech bubble, a
 * cloth-coloured panel rather than a white card, no proactive pop-up, and one
 * plain sentence disclosing what it is before the visitor types anything.
 *
 * On phones it takes the bottom sheet an app would use, sized to leave the
 * page visible above it; on desktop it is a panel anchored to the launcher.
 */

type Role = 'user' | 'assistant';

type Message = {
  id: string;
  role: Role;
  content: string;
  /** Attached by the offline engine when it has a page worth pointing at. */
  link?: { label: string; href: string };
};

const HISTORY_LIMIT = 20;

/** How long a pair of suggestions stays before the next pair takes its place. */
const SUGGESTION_ROTATE_MS = 2000;

/**
 * Has the visitor started asking to order something rather than to understand
 * something?
 *
 * Matched against their own words. See `bookingIntent` for why the list is
 * deliberately narrow and why "price" is not in it.
 */
function wantsToOrder(text: string) {
  const t = text.toLowerCase();
  return bookingIntent.some((phrase) => t.includes(phrase));
}

/** Turns bare site paths in the model's text into real links. */
function renderWithLinks(text: string) {
  const parts = text.split(/(\/(?:process|our-story|shop|care|shipping|journal|contact|product)[a-z0-9/-]*)/gi);

  return parts.map((part, i) => {
    if (i % 2 === 1) {
      return (
        <Link
          key={i}
          href={part}
          className="font-medium text-primary underline underline-offset-2"
        >
          {part}
        </Link>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

/**
 * One message. Lakshmi's carry her mark on the left and sit on the card
 * colour; the visitor's sit on the right in the store's red.
 */
function Bubble({
  role,
  expanded,
  children,
}: {
  role: Role;
  expanded: boolean;
  children: React.ReactNode;
}) {
  if (role === 'user') {
    return (
      <div
        className={cn(
          'ml-auto rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground',
          expanded ? 'max-w-[70%]' : 'max-w-[85%]',
        )}
      >
        {children}
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-chay-600 to-chay-800 font-display text-xs text-cotton-50"
      >
        L
      </span>
      <div
        className={cn(
          'min-w-0 rounded-2xl rounded-tl-md border border-border bg-card px-4 py-2.5 text-sm leading-relaxed text-foreground shadow-sm',
          expanded ? 'max-w-[80%]' : 'max-w-[88%]',
        )}
      >
        {children}
      </div>
    </div>
  );
}

function newId() {
  return Math.random().toString(36).slice(2);
}

/**
 * The two places a person can actually start an order.
 *
 * Links, not chat messages — the handover to a human happens on a page.
 *
 * ---------------------------------------------------------------------------
 * Nothing closes the panel here, and that is deliberate
 * ---------------------------------------------------------------------------
 *
 * The obvious addition is `onClick={() => setOpen(false)}` so the sheet gets
 * out of the way. It is not here for two reasons. It is redundant — the
 * `pathname` effect already closes the panel on every route change, which is
 * the correct place for it because it fires *after* the navigation rather than
 * alongside it. And it is a hazard: closing the panel unmounts the portal these
 * anchors live in, in the same commit as the click, which is a good way to lose
 * the navigation the click was for.
 *
 * Verified end to end — pressing a link lands on its page and the panel is
 * gone when it gets there.
 */
function BookingActions() {
  return (
    <div className="pt-1">
      <p className="font-inscription text-label uppercase tracking-[0.16em] text-muted-foreground">
        Where to go next
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {bookingActions.map((action) => (
          <li key={action.href}>
            <Link
              href={action.href}
              className="group flex min-h-[2.75rem] items-center gap-3 rounded-lg border border-primary/35 bg-primary/[0.06] px-3 py-2 text-left transition-colors hover:border-primary/60 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium leading-snug text-foreground">
                  {action.label}
                </span>
                <span className="mt-0.5 block text-label leading-snug text-muted-foreground">
                  {action.hint}
                </span>
              </span>
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-primary transition-transform duration-300 motion-safe:group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Two suggestions, in two rows, changing every couple of seconds.
 *
 * Two rather than all eight because the panel opens on a phone at 78svh with a
 * greeting, a disclosure and a composer already in it — four buttons filled the
 * remaining space and turned an invitation into a form. Two is a pair of
 * examples; the rotation is what keeps it from also being a narrow one.
 *
 * ---------------------------------------------------------------------------
 * Reduced motion shows all eight instead
 * ---------------------------------------------------------------------------
 *
 * This is the site's rule applied literally: decorative motion stops, but
 * scroll- or time-driven *content* must still resolve to its full state. The
 * rotation is not decoration — it is the only way the other six questions are
 * ever seen — so switching it off has to be paired with showing them, or a
 * reduced-motion reader silently loses three quarters of the content.
 *
 * The buttons carry no `key` tied to the text, so React updates the label in
 * place rather than remounting: the pair cross-fades instead of the list
 * reflowing, and a button under the pointer stays the same DOM node.
 */
function Suggestions({
  pair,
  ordering,
  all = false,
  onAsk,
  onHoverChange,
}: {
  pair: number;
  ordering: boolean;
  /** Every suggestion at once (the maximized window has the room). */
  all?: boolean;
  onAsk: (prompt: string) => void;
  onHoverChange: (hovering: boolean) => void;
}) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  // Ordering wins over everything: the visitor has stopped browsing.
  if (ordering) return <BookingActions />;

  const shown = reduced || all
    ? [...starterPrompts]
    : [starterPrompts[pair], starterPrompts[(pair + 1) % starterPrompts.length]];

  return (
    <div
      className="pt-1"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onFocusCapture={() => onHoverChange(true)}
      onBlurCapture={() => onHoverChange(false)}
    >
      <ul className={cn('flex flex-col gap-2', all && 'sm:grid sm:grid-cols-2')}>
        {shown.map((prompt, i) => (
          <li key={reduced || all ? prompt : i}>
            <button
              type="button"
              onClick={() => onAsk(prompt)}
              className={cn(
                'group flex min-h-[2.75rem] w-full items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-left text-sm leading-snug',
                'transition-colors hover:border-primary/50 hover:bg-primary/5',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              )}
            >
              <span className="min-w-0 flex-1">{prompt}</span>
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>

      {/*
        The pair is not announced as it changes.

        A live region here would read two new questions aloud every two seconds,
        which is the `aria-live` failure this codebase already documents for
        streaming replies. A screen reader user gets the full list instead —
        `prefers-reduced-motion` is commonly set alongside, and the composer
        below is the real affordance in any case.
      */}
    </div>
  );
}

export function StoreAssistant() {
  const [open, setOpen] = useState(false);
  /** Maximized: a large window on a desktop, the whole screen on a phone. */
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * What the screen reader is told. Written once, when a reply is complete —
   * never during streaming. Kept separate from `messages` so re-rendering the
   * transcript cannot re-trigger an announcement.
   */
  const [announcement, setAnnouncement] = useState('');

  /**
   * Which pair of suggestions is showing.
   *
   * An index into `starterPrompts`, stepping by two. See the rotation effect.
   */
  const [pair, setPair] = useState(0);
  /** Latched once the visitor asks to order something. Never unlatched. */
  const [ordering, setOrdering] = useState(false);
  /** The pointer is over the suggestions, so the rotation holds still. */
  const [hoveringPrompts, setHoveringPrompts] = useState(false);

  /**
   * `document.body` does not exist while the tree is being described on the
   * server, and `createPortal` needs a real node. This component is already
   * `ssr: false` at its import site, but that is the dock's decision to make
   * and not something this file should depend on.
   */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const panelId = useId();
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Close on route change: the visitor acted on something the assistant said,
  // and leaving the panel over the new page hides the thing they asked for.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  /*
    The two suggestions, changing every couple of seconds.

    Four conditions stop it, and each is a real one rather than a precaution:

      - **The panel is shut.** A timer running behind a closed sheet is pure
        waste on a control that sits on every page of the site.
      - **The conversation has started.** The suggestions are only rendered
        while `messages` is empty; rotating an unmounted list is the same waste.
      - **The pointer is on them.** Text that changes under a cursor about to
        click it is the oldest trap in this pattern — the visitor presses one
        question and sends another.
      - **Reduced motion.** Content that swaps itself on a timer is movement,
        and a reader who asked for less of it should get the first pair and be
        left alone. This is not a decorative animation that can simply be
        skipped: the other six questions have to stay reachable, so under
        reduced motion the panel shows all eight at once instead. Nothing is
        lost, which is the rule for reduced motion on this site.
  */
  useEffect(() => {
    if (!open || messages.length > 0 || ordering || hoveringPrompts) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const id = setInterval(() => {
      setPair((p) => (p + 2) % starterPrompts.length);
    }, SUGGESTION_ROTATE_MS);
    return () => clearInterval(id);
  }, [open, messages.length, ordering, hoveringPrompts]);

  // A fresh panel starts at the first pair rather than wherever the last
  // conversation left the rotation.
  useEffect(() => {
    if (open) setPair(0);
    else setExpanded(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Keep the newest message in view while it streams in.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || streaming) return;

      /*
        Latch the ordering intent from the visitor's own words.

        This changes what is offered *alongside* the answer; it does not
        intercept the question. Lakshmi still answers it properly — she simply
        also puts the two places a person can actually act in front of the
        reader, because she is explicitly not allowed to agree a price or a
        date herself.

        Latched, never unlatched: somebody who has said "buy" once is in
        that conversation now, and taking the links away again when their next
        message happens not to contain a keyword would be worse than leaving
        them.
      */
      if (wantsToOrder(trimmed)) setOrdering(true);

      setError(null);
      setInput('');
      setAnnouncement('');

      const history = [...messages, { id: newId(), role: 'user' as const, content: trimmed }];
      const replyId = newId();

      // Accumulated separately from state so the completion announcement has
      // the whole reply without having to read it back out of `messages`.
      let replyText = '';

      setMessages([...history, { id: replyId, role: 'assistant', content: '' }]);
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: history
              .slice(-HISTORY_LIMIT)
              .map(({ role, content }) => ({ role, content })),
          }),
        });

        if (!response.ok || !response.body) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? 'The assistant is unreachable just now.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        // Parse SSE frames incrementally — a chunk boundary can land anywhere,
        // including mid-frame, so only complete `\n\n`-terminated frames are
        // consumed and the remainder stays buffered.
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const eventLine = frame.match(/^event: (.+)$/m)?.[1];
            const dataLine = frame.match(/^data: (.+)$/m)?.[1];
            if (!eventLine || !dataLine) continue;

            const payload = JSON.parse(dataLine);

            if (eventLine === 'delta') {
              replyText += payload.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === replyId ? { ...m, content: m.content + payload.text } : m,
                ),
              );
            } else if (eventLine === 'done' && payload.link) {
              setMessages((prev) =>
                prev.map((m) => (m.id === replyId ? { ...m, link: payload.link } : m)),
              );
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError((err as Error).message);
        setAnnouncement((err as Error).message);
        setMessages((prev) => prev.filter((m) => m.id !== replyId || m.content));
      } finally {
        setStreaming(false);
        abortRef.current = null;
        // One announcement, after the reply has finished arriving.
        if (replyText) setAnnouncement(replyText);
      }
    },
    [messages, streaming],
  );

  const stop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  return (
    <>
      {/* Launcher */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          /*
            A circle at every width, with its words shown beside it on hover.

            It was a labelled pill from `sm` up, and on a desktop the pill sat
            over product prices and the purchase panel as the page
            scrolled under it. The circle covers 48px; the words still appear
            for anyone who points at it, and are always announced.

            The pill is 132px wide, and it is fixed over the bottom-right of a
            390px screen — which is exactly where the hero's primary call to
            action sits when the page is at rest. "Ask Lakshmi" was drawn on
            top of "See what is in the store", so the one control the whole
            hero is built to earn was partly buried by a launcher for a
            secondary one. A 48px circle clears it, and costs nothing: the
            label is still announced, and there is room for the words again as
            soon as there is a screen wide enough to spare them.
          */
          'group pointer-events-auto relative flex h-12 w-12 items-center justify-center rounded-full',
          'border border-primary/25 bg-primary text-primary-foreground',
          'shadow-[0_8px_24px_-10px_hsl(var(--primary)/0.7)]',
          'transition-transform duration-300 ease-out hover:scale-[1.03]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          open && 'scale-95',
        )}
      >
        {open ? (
          <X className="h-[1.15rem] w-[1.15rem] shrink-0" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-[1.15rem] w-[1.15rem] shrink-0" aria-hidden="true" />
        )}
        <span className="sr-only">{open ? 'Close' : assistantIdentity.label}</span>
        {/* The words, on a pointer that can hover: they slide out to the left
            of the circle on hover or keyboard focus and take no room, and
            cover nothing, the rest of the time. Decorative: the button's own
            label above is what is announced. */}
        {!open && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-full bg-kasim-900 px-3.5 py-1.5 font-inscription text-sm tracking-[0.06em] text-cotton-50 opacity-0 shadow-lg transition-[opacity,transform] duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:translate-x-1 motion-safe:group-hover:translate-x-0 motion-safe:group-focus-visible:translate-x-0 [@media(hover:hover)]:block"
          >
            {assistantIdentity.label}
          </span>
        )}
      </button>

      {/*
        Panel

        Portalled to <body>, and that is load-bearing rather than tidiness.

        This component is rendered inside `FloatingDock`, whose column carries
        `translate-y-0` so it can slide away on a phone. A transform on an
        ancestor makes that ancestor the containing block for every
        `position: fixed` descendant — so `inset-x-0 bottom-0` on the sheet
        below resolved against a 48px-wide column pinned to the right margin,
        not against the viewport. The chat panel opened 48px wide and 658px
        tall: a vertical ribbon of clipped words, on the one control that is
        supposed to answer questions. The `md:hidden` scrim was constrained the
        same way and covered nothing.

        Portalling also takes the panel out of the `inert` the dock sets on
        itself while retracted, which would otherwise make an open panel
        unfocusable the moment the reader scrolled down behind it.
      */}
      {open && mounted && createPortal(
        <>
          {/* Scrim: on a phone always, and on a desktop while maximized — the
              page behind should stop competing for attention. */}
          <div
            className={cn(
              'fixed inset-0 z-40 bg-kasim-950/45 backdrop-blur-[2px]',
              expanded ? 'block' : 'md:hidden',
            )}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <div
            id={panelId}
            role="dialog"
            aria-modal={expanded ? 'true' : 'false'}
            aria-label={`${assistantIdentity.label}, ${assistantIdentity.role}`}
            className={cn(
              'pointer-events-auto fixed z-50 flex flex-col overflow-hidden',
              'border border-border bg-cotton-50 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.55)] dark:bg-card',
              expanded
                ? // Maximized: the whole screen on a phone, a large window on a desktop.
                  'inset-0 h-svh rounded-none md:inset-x-auto md:bottom-6 md:right-6 md:top-auto md:h-[min(48rem,calc(100svh-3rem))] md:w-[min(60rem,calc(100vw-3rem))] md:rounded-lg'
                : // Phone: bottom sheet, clear of the tab bar. Desktop: anchored above the launcher.
                  'inset-x-0 bottom-0 h-[82svh] rounded-t-2xl md:inset-x-auto md:bottom-24 md:right-6 md:h-[min(38rem,74svh)] md:w-[26rem] md:rounded-lg',
              'motion-safe:animate-panel-open',
            )}
          >
            {/* ---- Header ---------------------------------------------------- */}
            <div className="relative flex items-center gap-3 bg-kasim-900 px-4 py-3.5 text-cotton-50">
              {/* A painted hairline along the foot of the header. */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-myrobalan-300/60 to-transparent"
              />
              <span
                aria-hidden="true"
                className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-chay-600 to-chay-800 ring-2 ring-myrobalan-300/50"
              >
                <span className="font-display text-lg leading-none text-cotton-50">L</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg leading-tight">{assistantIdentity.name}</p>
                <p className="truncate text-xs text-cotton-200">AI assistant · {site.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-pressed={expanded}
                title={expanded ? 'Restore' : 'Maximize'}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-cotton-100 transition-colors hover:bg-cotton-50/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50"
              >
                {expanded ? (
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="sr-only">{expanded ? 'Restore the chat to its usual size' : 'Maximize the chat'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close"
                className="-mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-cotton-100 transition-colors hover:bg-cotton-50/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cotton-50"
              >
                <X className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
                <span className="sr-only">Close the assistant</span>
              </button>
            </div>

            {/* What it is, once, in one quiet line under the header. */}
            <p className="flex items-start gap-2 border-b border-border bg-cotton-100 px-4 py-2 text-xs leading-relaxed text-muted-foreground dark:bg-muted/40">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{assistantIdentity.disclosure}</span>
            </p>

            {/* ---- Transcript ------------------------------------------------ */}
            {/*
              Deliberately NOT a live region: streaming into one makes a screen
              reader announce every few tokens. The reply is announced once,
              complete, from the status region below.
            */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto px-4 py-5 sm:px-5"
              // Lenis must not swallow this element's scroll.
              data-lenis-prevent
            >
              <div className={cn('flex flex-col gap-4', expanded && 'mx-auto max-w-3xl')}>
                {messages.length === 0 && (
                  <>
                    <Bubble role="assistant" expanded={expanded}>
                      {assistantIdentity.greeting}
                    </Bubble>
                    <div className="pl-10">
                      <p className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                        Try asking
                      </p>
                      <Suggestions
                        pair={pair}
                        ordering={ordering}
                        all={expanded}
                        onAsk={(prompt) => void send(prompt)}
                        onHoverChange={setHoveringPrompts}
                      />
                    </div>
                  </>
                )}

                {/* The ordering pair once the conversation is under way, under it. */}
                {messages.length > 0 && ordering && (
                  <div className="pl-10">
                    <BookingActions />
                  </div>
                )}

                {messages.map((message) => (
                  <Bubble key={message.id} role={message.role} expanded={expanded}>
                    {message.content === '' && streaming ? (
                      <span className="flex gap-1 py-1.5" aria-label="Thinking">
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className="h-1.5 w-1.5 animate-pulse rounded-full bg-foreground/40"
                            style={{ animationDelay: `${i * 160}ms` }}
                          />
                        ))}
                      </span>
                    ) : (
                      <span className="whitespace-pre-wrap">
                        {message.role === 'assistant' ? renderWithLinks(message.content) : message.content}
                      </span>
                    )}
                    {message.link && (
                      <Link
                        href={message.link.href}
                        className="mt-2.5 flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
                      >
                        {message.link.label}
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </Bubble>
                ))}

                {error && (
                  <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>
            </div>

            {/* The single live region: the completed reply, announced once. */}
            <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
              {streaming ? `${assistantIdentity.name} is answering…` : announcement}
            </p>

            {/* ---- Composer -------------------------------------------------- */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
              className="border-t border-border bg-background px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4"
            >
              <div
                className={cn(
                  'flex items-end gap-2 rounded-xl border border-input bg-card py-1.5 pl-4 pr-1.5 shadow-sm transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15',
                  expanded && 'mx-auto max-w-3xl',
                )}
              >
                <label htmlFor={`${panelId}-input`} className="sr-only">
                  Your question
                </label>
                <textarea
                  id={`${panelId}-input`}
                  ref={inputRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    // Grows with what is typed, up to five lines; no scrollbar
                    // on a single line.
                    const el = e.currentTarget;
                    el.style.height = 'auto';
                    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={(e) => {
                    // Enter sends; Shift+Enter breaks the line.
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void send(input);
                    }
                  }}
                  rows={1}
                  maxLength={2000}
                  placeholder="Ask about a piece, the dyes or delivery…"
                  className="max-h-[120px] min-h-[2.5rem] flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground focus:!outline-none focus-visible:!outline-none focus-visible:!ring-0 focus-visible:!shadow-none"
                />
                {streaming ? (
                  <button
                    type="button"
                    onClick={stop}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-muted text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span className="sr-only">Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-chay-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-muted disabled:text-muted-foreground"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Send</span>
                  </button>
                )}
              </div>
              <p
                className={cn(
                  'mt-1.5 hidden px-1 text-[0.6875rem] text-muted-foreground [@media(hover:hover)]:block',
                  expanded && 'mx-auto max-w-3xl',
                )}
              >
                Enter to send · Shift + Enter for a new line
              </p>
            </form>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
