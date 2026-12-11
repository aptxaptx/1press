/**
 * Tiny Claude Messages API client for the press pipeline (fetch, no SDK dependency, per the
 * press lane brief). Every call is recorded in ai_usage with its cost so the daily budget
 * (section 33) can see it. Never called in tests: they run without ANTHROPIC_API_KEY or mock it.
 */
import { db, type Sql } from '@1press/db';

export const MODELS = {
  /** Reprints, vision analysis, hierarchy review. */
  strong: 'claude-opus-5-5',
  /** Short copy such as the Taste DNA one-liner. */
  cheap: 'claude-haiku-5-5',
} as const;

/** US dollars per million tokens (Anthropic first-party rates, cached 2026-11). */
export const PRICES_PER_MTOK: Record<string, { input: number; output: number }> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

export function isAiLive(): boolean {
  // Product policy: Press uses the deterministic template renderer only.
  return false;
}

export function costCents(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES_PER_MTOK[model] ?? { input: 4, output: 20 };
  return ((inputTokens * p.input + outputTokens * p.output) / 1_000_000) * 100;
}

export type ContentBlock =
  | { type: 'text'; text: string }
  | {
      type: 'image';
      source: {
        type: 'base64';
        media_type: 'image/png' | 'image/jpeg' | 'image/webp';
        data: string;
      };
    };

export interface ClaudeCall {
  feature: string;
  model: string;
  system?: string;
  content: ContentBlock[] | string;
  maxTokens?: number;
  effort?: 'low' | 'medium' | 'high';
  refId?: string | null;
  timeoutMs?: number;
  sql?: Sql;
}

export interface ClaudeReply {
  text: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
}

export class AiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export async function callClaude(call: ClaudeCall): Promise<ClaudeReply> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiError('ANTHROPIC_API_KEY is not set');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), call.timeoutMs ?? 90_000);
  let res: Response;
  try {
    const base = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');
    res = await fetch(`${base}/v1/messages`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: call.model,
        max_tokens: call.maxTokens ?? 16000,
        ...(call.system ? { system: call.system } : {}),
        ...(call.effort ? { output_config: { effort: call.effort } } : {}),
        messages: [{ role: 'user', content: call.content }],
      }),
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new AiError(`Claude API ${res.status}: ${body.slice(0, 300)}`, res.status);
  }
  const json = (await res.json()) as {
    content?: { type: string; text?: string }[];
    stop_reason?: string;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const inputTokens = json.usage?.input_tokens ?? 0;
  const outputTokens = json.usage?.output_tokens ?? 0;
  const cents = costCents(call.model, inputTokens, outputTokens);
  await recordUsage(call, inputTokens, outputTokens, cents);
  if (json.stop_reason === 'refusal') throw new AiError('Claude declined the request');
  const text = (json.content ?? [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text ?? '')
    .join('');
  return { text, inputTokens, outputTokens, costCents: cents };
}

async function recordUsage(call: ClaudeCall, input: number, output: number, cents: number) {
  try {
    const sql = call.sql ?? db();
    await sql`insert into public.ai_usage (feature, model, input_tokens, output_tokens, cost_cents, ref_id)
      values (${call.feature}, ${call.model}, ${input}, ${output}, ${cents}, ${call.refId ?? null})`;
  } catch (err) {
    console.error('[press] ai_usage insert failed', err);
  }
}

/** Pull the first JSON object or array out of a model reply (tolerates code fences). */
export function extractJson<T = unknown>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced ? fenced[1]! : text).trim();
  const start = body.search(/[[{]/);
  const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'));
  if (start < 0 || end < start) throw new AiError('No JSON in model reply');
  return JSON.parse(body.slice(start, end + 1)) as T;
}

/** Today's AI spend in cents (UTC day), all features. */
export async function spentTodayCents(sql: Sql, since: Date): Promise<number> {
  const [row] = await sql<{ total: string | null }[]>`
    select coalesce(sum(cost_cents), 0)::text as total from public.ai_usage where created_at >= ${since}`;
  return Number(row?.total ?? 0);
}
