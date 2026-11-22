import { returnWindowDays } from '@/content/policy';

/**
 * Returns: the window, the states and the legal moves between them.
 *
 * Free of `server-only` and of any database import, like `lib/orders.ts`: the
 * admin controls are a client component and need the same labels and the same
 * table the server enforces.
 */

export const RETURN_STATUSES = ['REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'CLOSED'] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const RETURN_LABELS: Record<ReturnStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  REJECTED: 'Not accepted',
  RECEIVED: 'Received back',
  CLOSED: 'Closed',
};

/** What the customer is told each state means. */
export const RETURN_DESCRIPTIONS: Record<ReturnStatus, string> = {
  REQUESTED: 'The store has your request and will reply.',
  APPROVED: 'Approved. Please keep the piece as it arrived until the store tells you how to send it back.',
  REJECTED: 'The store could not accept this return. The reply explains why.',
  RECEIVED: 'The piece has reached the store and is being checked.',
  CLOSED: 'This return is complete.',
};

/** States in which a request is still live. At most one per order. */
export const OPEN_RETURN_STATUSES = ['REQUESTED', 'APPROVED', 'RECEIVED'] as const;

export function isOpenReturn(status: string): boolean {
  return (OPEN_RETURN_STATUSES as readonly string[]).includes(status);
}

const TRANSITIONS: Record<string, readonly string[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  // CLOSED straight from APPROVED is the exit for a return that never arrives
  // (the customer changed their mind, or the parcel was never sent). Without
  // it that order could never take another request.
  APPROVED: ['RECEIVED', 'CLOSED'],
  RECEIVED: ['CLOSED'],
  REJECTED: [],
  CLOSED: [],
};

export function canMoveReturn(from: string, to: string): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function returnTargets(from: string): readonly string[] {
  return TRANSITIONS[from] ?? [];
}

export function returnLabel(status: string): string {
  return RETURN_LABELS[status as ReturnStatus] ?? status;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The last moment a return may be requested, or null if the order was not delivered. */
export function returnWindowEnds(
  deliveredAt: Date | null,
  days: number = returnWindowDays,
): Date | null {
  if (!deliveredAt) return null;
  return new Date(deliveredAt.getTime() + days * DAY_MS);
}

export type ReturnEligibility =
  | { ok: true; endsAt: Date }
  | { ok: false; reason: 'not-delivered' | 'window-closed' | 'already-returned' };

/**
 * Whether a customer may open a return now.
 *
 * Measured from the delivery date the store recorded, not from the order date:
 * a piece painted over several weeks must not use up the window before it
 * arrives.
 *
 * `pieceReceived` is true when any earlier return on this order reached
 * RECEIVED, i.e. the piece is already back with the store. That is the end of
 * the road for the order: a second return would be asking to send back
 * something that is no longer the customer's, and, if the store put the first
 * one back on sale, receiving it again would put the same piece on sale twice.
 * A return that was rejected, or closed without the piece ever arriving, does
 * not count, so a customer can still ask again after either. The same rule is
 * enforced by the database (`ReturnRequest_one_received_per_order`); this is
 * the readable half of it.
 */
export function returnEligibility(
  order: { status: string; deliveredAt: Date | null; pieceReceived?: boolean },
  now: Date = new Date(),
  days: number = returnWindowDays,
): ReturnEligibility {
  if (order.status !== 'DELIVERED') return { ok: false, reason: 'not-delivered' };
  const endsAt = returnWindowEnds(order.deliveredAt, days);
  if (!endsAt) return { ok: false, reason: 'not-delivered' };
  if (order.pieceReceived) return { ok: false, reason: 'already-returned' };
  if (now.getTime() > endsAt.getTime()) return { ok: false, reason: 'window-closed' };
  return { ok: true, endsAt };
}
