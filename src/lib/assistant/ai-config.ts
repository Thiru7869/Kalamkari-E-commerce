/**
 * Whether the assistant may answer through the paid Messages API, and on what terms.
 *
 * A key on its own used to switch the AI path on, with no ceiling on spend
 * beyond a per-address rate limit that any number of addresses multiply. The
 * AI path now needs all three of:
 *
 *  - `NEXT_PUBLIC_ASSISTANT_AI=1`, an explicit decision (public because the
 *    privacy page, rendered at build, must say so when it is on);
 *  - `ANTHROPIC_API_KEY`;
 *  - `ASSISTANT_DAILY_LIMIT`, the most AI answers the store will pay for in one
 *    UTC day, counted across every server instance (`daily-budget.ts`).
 *
 * Anything missing means the assistant answers from the store's own written
 * notes (`local.ts`), as it always has without a key. `productionEnvProblems`
 * refuses a production deployment that switches it on without the other two.
 *
 * Pure: the environment is passed in.
 */

export const DEFAULT_ASSISTANT_MODEL = 'claude-opus-5-5';

export type AssistantAiConfig =
  | { enabled: true; apiKey: string; model: string; dailyLimit: number }
  | { enabled: false; reason: 'switched-off' | 'no-key' | 'no-daily-limit' };

export function assistantAiConfig(env: Record<string, string | undefined> = process.env): AssistantAiConfig {
  if (env.NEXT_PUBLIC_ASSISTANT_AI !== '1') return { enabled: false, reason: 'switched-off' };
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return { enabled: false, reason: 'no-key' };
  const dailyLimit = Number(env.ASSISTANT_DAILY_LIMIT?.trim());
  if (!Number.isInteger(dailyLimit) || dailyLimit <= 0) return { enabled: false, reason: 'no-daily-limit' };
  const model = env.ASSISTANT_MODEL?.trim() || DEFAULT_ASSISTANT_MODEL;
  return { enabled: true, apiKey, model, dailyLimit };
}

/** True when the privacy page must disclose that questions go to Anthropic. */
export function assistantAiDisclosed(env: Record<string, string | undefined> = process.env): boolean {
  return env.NEXT_PUBLIC_ASSISTANT_AI === '1';
}

/**
 * Caps on what one request may send. Per message and per turn count were
 * already enforced; the total bounds the input tokens a single call can bill.
 */
export const ASSISTANT_INPUT_LIMITS = {
  maxMessageChars: 2000,
  maxHistoryTurns: 20,
  maxTotalChars: 8000,
} as const;
