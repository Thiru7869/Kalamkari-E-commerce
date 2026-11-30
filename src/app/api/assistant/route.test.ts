import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * P1-5: the paid assistant path must be opt-in, capped per day, and bounded in
 * input. The Anthropic SDK is replaced by a recorder; nothing here reaches the
 * real API or spends money.
 */

const sdk = vi.hoisted(() => ({ constructed: 0, calls: [] as { model: string; total: number }[] }));

vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    constructor() {
      sdk.constructed += 1;
    }
    messages = {
      stream: (params: { model: string; messages: { content: string }[] }) => {
        sdk.calls.push({ model: params.model, total: params.messages.length });
        const events = [{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'From the model.' } }];
        return {
          async *[Symbol.asyncIterator]() {
            yield* events;
          },
          finalMessage: async () => ({ stop_reason: 'end_turn' }),
        };
      },
    };
  },
}));

vi.mock('@/lib/rate-limit', () => ({
  limitByIp: async () => ({ ok: true, retryAfterSeconds: 0, degraded: false }),
  tooManyRequests: () => new Response(null, { status: 429 }),
}));

vi.mock('@/lib/assistant/system-prompt', () => ({
  buildSystemPrompt: async () => [{ type: 'text', text: 'system' }],
}));

import { POST } from '@/app/api/assistant/route';
import { resetAssistantBudget } from '@/lib/assistant/daily-budget';
import { assistantAiConfig, DEFAULT_ASSISTANT_MODEL } from '@/lib/assistant/ai-config';

const ask = (messages: { role: string; content: string }[] = [{ role: 'user', content: 'How long does shipping take?' }]) =>
  POST(
    new Request('http://localhost/api/assistant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages }),
    }),
  );

const text = async (response: Response) => {
  const body = await response.text();
  return [...body.matchAll(/"text":"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`)).join('');
};

const enable = (limit = '2') => {
  vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI', '1');
  vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-not-a-real-key');
  vi.stubEnv('ASSISTANT_DAILY_LIMIT', limit);
};

beforeEach(() => {
  sdk.constructed = 0;
  sdk.calls.length = 0;
  resetAssistantBudget();
  vi.stubEnv('VERCEL_ENV', '');
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.stubEnv('NEXT_PUBLIC_ASSISTANT_AI', '');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('ASSISTANT_DAILY_LIMIT', '');
  vi.stubEnv('ASSISTANT_MODEL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('assistantAiConfig', () => {
  it('is off unless switched on, keyed and capped', () => {
    expect(assistantAiConfig({})).toEqual({ enabled: false, reason: 'switched-off' });
    expect(assistantAiConfig({ ANTHROPIC_API_KEY: 'k', ASSISTANT_DAILY_LIMIT: '5' }).enabled).toBe(false);
    expect(assistantAiConfig({ NEXT_PUBLIC_ASSISTANT_AI: '1', ASSISTANT_DAILY_LIMIT: '5' })).toMatchObject({
      reason: 'no-key',
    });
    for (const bad of ['', '0', '-1', '1.5', 'many']) {
      expect(
        assistantAiConfig({ NEXT_PUBLIC_ASSISTANT_AI: '1', ANTHROPIC_API_KEY: 'k', ASSISTANT_DAILY_LIMIT: bad }),
      ).toMatchObject({ reason: 'no-daily-limit' });
    }
  });

  it('uses the configured model, defaulting to the current one', () => {
    const on = { NEXT_PUBLIC_ASSISTANT_AI: '1', ANTHROPIC_API_KEY: 'k', ASSISTANT_DAILY_LIMIT: '5' };
    expect(assistantAiConfig(on)).toMatchObject({ enabled: true, model: DEFAULT_ASSISTANT_MODEL, dailyLimit: 5 });
    expect(assistantAiConfig({ ...on, ASSISTANT_MODEL: 'claude-haiku-5-5' })).toMatchObject({
      model: 'claude-haiku-5-5',
    });
  });
});

describe('POST /api/assistant', () => {
  it('answers from the written notes, without the SDK, when a key is set but AI is not switched on', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-test-not-a-real-key');
    const response = await ask();
    expect(response.status).toBe(200);
    expect(await text(response)).not.toBe('');
    expect(sdk.constructed).toBe(0);
  });

  it('answers from the written notes when switched on without a daily cap', async () => {
    enable('');
    await (await ask()).text();
    expect(sdk.constructed).toBe(0);
  });

  it('uses the model when switched on, and stops paying once the daily cap is spent', async () => {
    enable('2');
    expect(await text(await ask())).toBe('From the model.');
    expect(await text(await ask())).toBe('From the model.');
    const third = await text(await ask());
    expect(third).not.toBe('From the model.');
    expect(sdk.calls).toHaveLength(2);
    expect(sdk.calls[0].model).toBe(DEFAULT_ASSISTANT_MODEL);
  });

  it('fails closed on the live deployment when the shared counter is not configured', async () => {
    enable('100');
    vi.stubEnv('VERCEL_ENV', 'production');
    await (await ask()).text();
    expect(sdk.calls).toHaveLength(0);
  });

  it('refuses a conversation over the total size cap before any call', async () => {
    enable('100');
    const long = Array.from({ length: 9 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: 'x'.repeat(1000),
    }));
    const response = await ask(long);
    expect(response.status).toBe(400);
    expect(sdk.calls).toHaveLength(0);
  });
});
