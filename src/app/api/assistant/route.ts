import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildSystemPrompt } from '@/lib/assistant/system-prompt';
import { answerLocally } from '@/lib/assistant/local';
import { limitByIp, tooManyRequests } from '@/lib/rate-limit';
import { log } from '@/lib/log';
import { ASSISTANT_INPUT_LIMITS, assistantAiConfig } from '@/lib/assistant/ai-config';
import { claimAssistantBudget } from '@/lib/assistant/daily-budget';

/**
 * The assistant endpoint.
 *
 * Streams from the Messages API as Server-Sent Events. Three things here are
 * load-bearing rather than incidental:
 *
 *  1. **It degrades instead of failing.** With no API key — or when the
 *     provider errors — it streams an answer from the local knowledge engine
 *     over the same wire format, so the client needs no separate code path.
 *  2. **The history is bounded and re-validated on every request.** The client
 *     sends the transcript back (this endpoint holds no session state), so it
 *     is treated as untrusted input: capped in turns and characters, roles
 *     forced to alternate, everything else rejected.
 *  3. **It is rate-limited per IP, in Redis.** A public, unauthenticated
 *     endpoint that spends money per call needs a ceiling, and the ceiling is
 *     generous enough that no real conversation ever meets it. The counter is
 *     shared across serverless instances (see lib/rate-limit-core.ts); the old
 *     per-process Map was reset by every cold start.
 *  4. **Paid answers are opt-in and capped per day.** A key alone no longer
 *     turns the AI path on (`assistantAiConfig`), and every paid call first
 *     claims one unit of a store-wide daily budget (`claimAssistantBudget`),
 *     which fails closed. A per-address limit alone does not bound spend: it
 *     multiplies by the number of addresses.
 */

export const runtime = 'nodejs';
// Live catalogue data — must never be cached at the route level.
export const dynamic = 'force-dynamic';

const MAX_MESSAGE_CHARS = ASSISTANT_INPUT_LIMITS.maxMessageChars;
const MAX_HISTORY_TURNS = ASSISTANT_INPUT_LIMITS.maxHistoryTurns;

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(MAX_MESSAGE_CHARS),
      }),
    )
    .min(1)
    .max(MAX_HISTORY_TURNS)
    .refine(
      (messages) => messages.reduce((sum, m) => sum + m.content.length, 0) <= ASSISTANT_INPUT_LIMITS.maxTotalChars,
      'Conversation too long.',
    ),
});

/* -------------------------------------------------------------------------- */
/* SSE helpers                                                                */
/* -------------------------------------------------------------------------- */

const encoder = new TextEncoder();

function sse(event: string, data: unknown) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

const streamHeaders = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  // Nginx and some CDNs buffer proxied responses, which turns a stream into
  // one delayed blob. This opts out.
  'X-Accel-Buffering': 'no',
};

/** Streams a fixed string in small chunks, so the fallback reads like the model. */
function streamText(text: string, link?: { label: string; href: string }) {
  return new ReadableStream({
    async start(controller) {
      const words = text.split(/(\s+)/);
      for (let i = 0; i < words.length; i += 3) {
        controller.enqueue(sse('delta', { text: words.slice(i, i + 3).join('') }));
        await new Promise((resolve) => setTimeout(resolve, 18));
      }
      controller.enqueue(sse('done', { link }));
      controller.close();
    },
  });
}

/* -------------------------------------------------------------------------- */
/* Handler                                                                    */
/* -------------------------------------------------------------------------- */

export async function POST(request: Request) {
  // Before the body is read: a flood should cost as little as possible.
  const limited = await limitByIp('assistant');
  if (!limited.ok) {
    return tooManyRequests(limited, {
      error: 'That is a lot of questions at once. Give me a minute to catch up.',
    });
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Malformed request.' }, { status: 400 });
  }

  // Force strict alternation and drop any leading assistant turn — the API
  // requires it, and a tampered transcript should fail here, not there.
  const messages = parsed.messages.filter((m, i, all) => {
    if (i === 0) return m.role === 'user';
    return m.role !== all[i - 1].role;
  });

  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  if (!lastUser) {
    return NextResponse.json({ error: 'No question found.' }, { status: 400 });
  }

  const answerFromNotes = () => {
    const local = answerLocally(lastUser.content);
    return new Response(streamText(local.text, local.link), { headers: streamHeaders });
  };

  const ai = assistantAiConfig();
  if (!ai.enabled) return answerFromNotes();

  // One unit of the store-wide daily budget per paid call; fails closed.
  const budget = await claimAssistantBudget(ai.dailyLimit);
  if (!budget.ok) return answerFromNotes();

  const client = new Anthropic({ apiKey: ai.apiKey });
  const system = await buildSystemPrompt();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const modelStream = client.messages.stream({
          model: ai.model,
          max_tokens: 1024,
          // A shop assistant should answer, not deliberate. Low effort keeps
          // the first token fast, which matters far more here than depth.
          output_config: { effort: 'low' },
          system,
          messages,
        });

        for await (const event of modelStream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            controller.enqueue(sse('delta', { text: event.delta.text }));
          }
        }

        const final = await modelStream.finalMessage();
        if (final.stop_reason === 'refusal') {
          controller.enqueue(
            sse('delta', {
              text: '\n\nI am not able to help with that one. The family answers messages themselves — /contact.',
            }),
          );
        }

        controller.enqueue(sse('done', {}));
      } catch (error) {
        // The visitor asked a real question; an outage upstream is not their
        // problem. Fall through to the local engine on the same stream.
        log.warn('assistant.fallback_to_local', { error });
        const local = answerLocally(lastUser.content);
        controller.enqueue(sse('delta', { text: local.text }));
        controller.enqueue(sse('done', { link: local.link }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: streamHeaders });
}
