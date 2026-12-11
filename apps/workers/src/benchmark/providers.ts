/**
 * Benchmark model providers. Each is enabled only when its key exists and it is listed in
 * BENCHMARK_PROVIDERS (default "anthropic"). Model ids are configurable so the monthly run can
 * follow each vendor's current flagship without a code change.
 */
import { callClaude, costCents as claudeCost } from '../press/ai';
import type { GenerateResult, Provider } from './runner';

const SYSTEM =
  'You are a product designer and front-end engineer. Return one complete HTML document and nothing else.';

export function anthropicProvider(
  model = process.env.BENCHMARK_CLAUDE_MODEL || 'claude-opus-5-5',
): Provider {
  return {
    model: model === 'claude-opus-5-5' ? 'Claude Opus 5.5' : model,
    provider: 'anthropic',
    async generate(prompt) {
      const r = await callClaude({
        feature: 'benchmark',
        model,
        system: SYSTEM,
        content: prompt,
        maxTokens: 16000,
        timeoutMs: 180_000,
      });
      return {
        html: r.text,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        costCents: claudeCost(model, r.inputTokens, r.outputTokens),
      };
    },
  };
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok)
    throw new Error(`${new URL(url).host} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export function openaiProvider(model = process.env.BENCHMARK_OPENAI_MODEL || 'gpt-5'): Provider {
  return {
    model: model.toUpperCase().startsWith('GPT') ? model.replace(/^gpt/i, 'GPT') : model,
    provider: 'openai',
    async generate(prompt): Promise<GenerateResult> {
      const json = (await postJson(
        'https://api.openai.com/v1/chat/completions',
        { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        {
          model,
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: prompt },
          ],
        },
      )) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const inputTokens = json.usage?.prompt_tokens ?? 0;
      const outputTokens = json.usage?.completion_tokens ?? 0;
      const rate = {
        input: Number(process.env.BENCHMARK_OPENAI_IN_PER_MTOK ?? 2),
        output: Number(process.env.BENCHMARK_OPENAI_OUT_PER_MTOK ?? 10),
      };
      return {
        html: json.choices?.[0]?.message?.content ?? '',
        inputTokens,
        outputTokens,
        costCents: ((inputTokens * rate.input + outputTokens * rate.output) / 1e6) * 100,
      };
    },
  };
}

export function geminiProvider(
  model = process.env.BENCHMARK_GEMINI_MODEL || 'gemini-2.5-pro',
): Provider {
  return {
    model: model.replace(/^gemini/i, 'Gemini'),
    provider: 'google',
    async generate(prompt): Promise<GenerateResult> {
      const json = (await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
        {
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        },
      )) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const inputTokens = json.usageMetadata?.promptTokenCount ?? 0;
      const outputTokens = json.usageMetadata?.candidatesTokenCount ?? 0;
      const rate = {
        input: Number(process.env.BENCHMARK_GEMINI_IN_PER_MTOK ?? 1.25),
        output: Number(process.env.BENCHMARK_GEMINI_OUT_PER_MTOK ?? 10),
      };
      const html = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
      return {
        html,
        inputTokens,
        outputTokens,
        costCents: ((inputTokens * rate.input + outputTokens * rate.output) / 1e6) * 100,
      };
    },
  };
}

/** Providers enabled by env: listed in BENCHMARK_PROVIDERS and keyed. */
export function enabledProviders(env: NodeJS.ProcessEnv = process.env): Provider[] {
  const wanted = (env.BENCHMARK_PROVIDERS || 'anthropic')
    .split(',')
    .map((s) => s.trim().toLowerCase());
  const out: Provider[] = [];
  if (wanted.includes('anthropic') && env.ANTHROPIC_API_KEY)
    out.push(anthropicProvider(env.BENCHMARK_CLAUDE_MODEL || undefined));
  if (wanted.includes('openai') && env.OPENAI_API_KEY)
    out.push(openaiProvider(env.BENCHMARK_OPENAI_MODEL || undefined));
  if (wanted.includes('google') && env.GEMINI_API_KEY)
    out.push(geminiProvider(env.BENCHMARK_GEMINI_MODEL || undefined));
  return out;
}
