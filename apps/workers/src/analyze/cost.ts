/**
 * Per-model prices for cost tracking (section 33). USD per million tokens.
 * These MUST be checked against https://platform.claude.com/docs/en/about-claude/pricing when a
 * model id changes; last checked 2026-12-11 (Haiku 5.5: prompts up to 100K tokens).
 */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export interface AiUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** US cents, fractional (sum per job, round when storing). */
  costCents: number;
}

/** Cost in US cents. Unknown models are priced as Opus so spend is never under-reported. */
export function costCents(model: string, usage: TokenUsage): number {
  const p = MODEL_PRICES[model] ?? MODEL_PRICES['claude-opus-5-5'];
  if (!p) return 0;
  const usd =
    (usage.input_tokens * p.input +
      usage.output_tokens * p.output +
      (usage.cache_read_input_tokens ?? 0) * p.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
    1_000_000;
  return Math.round(usd * 100 * 10000) / 10000;
}

export function toAiUsage(model: string, usage: TokenUsage): AiUsage {
  return {
    model,
    inputTokens:
      usage.input_tokens +
      (usage.cache_read_input_tokens ?? 0) +
      (usage.cache_creation_input_tokens ?? 0),
    outputTokens: usage.output_tokens,
    costCents: costCents(model, usage),
  };
}
