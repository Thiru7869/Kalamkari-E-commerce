import 'server-only';

import { auth } from '@/auth';
import { log } from '@/lib/log';
import { limitByKey } from '@/lib/rate-limit';

/**
 * The guard for admin server actions and admin route handlers.
 *
 * A server action is a public POST endpoint: the layout guard does not cover it
 * (CLAUDE.md, "Admin routes"), so every admin write checks the role itself,
 * before reading or writing anything.
 *
 * Lives here rather than in an action file because a `'use server'` module's
 * exports are all callable from the browser; this must never be one of them.
 */

export type AdminActor = { id: string };

export type AdminCheck =
  | { ok: true; admin: AdminActor }
  | { ok: false; reason: 'denied' | 'rate-limited' };

/**
 * `denied` for anyone who is not an ADMIN (logged as the user id, never an
 * email); `rate-limited` for an admin writing faster than a person can.
 */
export async function checkAdminWrite(action: string): Promise<AdminCheck> {
  const session = await auth();
  if (session?.user?.role !== 'ADMIN' || !session.user.id) {
    log.warn('admin.denied', { action, user: session?.user?.id ?? null });
    return { ok: false, reason: 'denied' };
  }
  const limit = await limitByKey('adminWrite', session.user.id);
  if (!limit.ok) {
    log.warn('admin.rate_limited', { action, admin: session.user.id });
    return { ok: false, reason: 'rate-limited' };
  }
  return { ok: true, admin: { id: session.user.id } };
}

export const ADMIN_DENIED_MESSAGE = 'Not authorised.';
export const ADMIN_RATE_LIMITED_MESSAGE = 'You are saving very quickly. Wait a moment and try again.';

export const adminFailure = (check: Extract<AdminCheck, { ok: false }>) =>
  check.reason === 'denied' ? ADMIN_DENIED_MESSAGE : ADMIN_RATE_LIMITED_MESSAGE;
