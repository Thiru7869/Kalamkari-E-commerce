import { Redis } from '@upstash/redis';
import { isProductionDeployment, upstashEnv } from '@/lib/env';
import { log } from '@/lib/log';

/**
 * The store-wide daily ceiling on paid assistant answers.
 *
 * One counter per UTC day in Upstash, shared by every serverless instance, so
 * the ceiling holds however many addresses are asking. It fails closed: if the
 * counter cannot be reached, or the shared store is not configured on the live
 * deployment, no paid call is made and the assistant answers from the store's
 * written notes instead. Outside production, with no Upstash, a per-process
 * counter stands in so the AI path can be tried locally.
 */

export type BudgetClaim = { ok: true; used: number } | { ok: false; reason: 'exhausted' | 'unavailable' };

const dayKey = (now: Date) => `svl:assistant:day:${now.toISOString().slice(0, 10)}`;

let redis: Redis | null = null;
const local = new Map<string, number>();

export async function claimAssistantBudget(limit: number, now: Date = new Date()): Promise<BudgetClaim> {
  const key = dayKey(now);
  const env = upstashEnv();

  if (!env) {
    if (isProductionDeployment()) {
      log.warn('assistant.budget_unavailable', { reason: 'upstash-unconfigured' });
      return { ok: false, reason: 'unavailable' };
    }
    const used = (local.get(key) ?? 0) + 1;
    local.set(key, used);
    return used <= limit ? { ok: true, used } : { ok: false, reason: 'exhausted' };
  }

  try {
    redis ??= new Redis({ url: env.url, token: env.token });
    const used = await redis.incr(key);
    // Two days, so a key read just after midnight UTC is still there.
    if (used === 1) await redis.expire(key, 2 * 24 * 60 * 60);
    if (used > limit) {
      if (used === limit + 1) log.warn('assistant.daily_limit_reached', { limit });
      return { ok: false, reason: 'exhausted' };
    }
    return { ok: true, used };
  } catch (error) {
    log.warn('assistant.budget_unavailable', { error });
    return { ok: false, reason: 'unavailable' };
  }
}

/** Test seam. */
export function resetAssistantBudget() {
  redis = null;
  local.clear();
}
