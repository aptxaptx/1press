/**
 * Benchmark runner (P3-03, CLAUDE.md section 26). For each model and brief, build the screen
 * twice: without and with 1press context (the same results the MCP would return), render each
 * to an image, and store run metadata and cost. Idempotent and resumable: a (month, model,
 * brief, condition) that is already done is skipped, so the job can be re-run after any crash.
 *
 * Providers are injected. Claude runs live when ANTHROPIC_API_KEY is set; other providers sit
 * behind their own keys and BENCHMARK_PROVIDERS. Runs are never simulated (DECISIONS D-24).
 */
import { randomUUID } from 'node:crypto';
import { BRIEFS, briefPrompt, type Brief } from '@1press/taste/benchmark/briefs';
import type { Sql } from '@1press/db';

export interface GenerateResult {
  html: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
}

export interface Provider {
  /** Stable model label shown on the leaderboard, e.g. "Claude Opus 5.5". */
  model: string;
  provider: string;
  generate(prompt: string): Promise<GenerateResult>;
}

/** Renders HTML to an image and returns its public URL. Must run offline (no network). */
export type Renderer = (
  html: string,
  opts: { width: number; height: number; key: string },
) => Promise<string>;

/** Returns the 1press context for a brief (what the MCP would hand the model), or null if none. */
export type ContextSource = (
  brief: Brief,
) => Promise<{ text: string; refs: Record<string, unknown> } | null>;

export interface RunOptions {
  sql: Sql;
  month: string;
  providers: Provider[];
  render: Renderer;
  context: ContextSource;
  briefs?: Brief[];
  /** Stop after this many new runs (for budget control); undefined means all. */
  limit?: number;
  log?: (msg: string) => void;
}

export interface RunSummary {
  created: number;
  skipped: number;
  failed: number;
  costCents: number;
}

/** Remove anything that could reach the network or run code before rendering a model's HTML. */
export function sanitizeHtml(raw: string): string {
  let html = raw.trim();
  const fence = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fence) html = fence[1]!.trim();
  return html
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script[^>]*>/gi, '')
    .replace(/<(iframe|object|embed|link|meta|base)[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /(src|href|srcset|action)\s*=\s*("|')\s*(https?:|\/\/|javascript:)[^"']*\2/gi,
      '$1=$2#$2',
    )
    .replace(/url\(\s*(["']?)(https?:|\/\/)[^)]*\)/gi, 'none')
    .replace(/@import[^;]+;/gi, '');
}

export function viewportFor(brief: Brief): { width: number; height: number } {
  return brief.platform === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
}

export async function runMonth(opts: RunOptions): Promise<RunSummary> {
  const { sql, month } = opts;
  const log = opts.log ?? (() => undefined);
  const briefs = opts.briefs ?? BRIEFS;
  const summary: RunSummary = { created: 0, skipped: 0, failed: 0, costCents: 0 };
  await sql`insert into benchmark_months (month, status) values (${month}, 'running') on conflict (month) do nothing`;
  outer: for (const brief of briefs) {
    const ctx = await opts.context(brief);
    for (const p of opts.providers) {
      for (const with1press of [false, true]) {
        if (opts.limit !== undefined && summary.created >= opts.limit) break outer;
        const existing = await sql<{ status: string }[]>`
          select status from benchmark_runs
          where month = ${month} and model = ${p.model} and brief_slug = ${brief.slug} and with_1press = ${with1press}`;
        if (existing[0]?.status === 'done') {
          summary.skipped++;
          continue;
        }
        if (with1press && !ctx) {
          log(`skip ${brief.slug} with 1press: no context`);
          summary.skipped++;
          continue;
        }
        const started = Date.now();
        await sql`
          insert into benchmark_runs (month, model, provider, brief_slug, with_1press, status, context)
          values (${month}, ${p.model}, ${p.provider}, ${brief.slug}, ${with1press}, 'running', ${sql.json((with1press ? ctx?.refs : {}) as never)})
          on conflict (month, model, brief_slug, with_1press) do update set status = 'running', error = null`;
        try {
          const out = await p.generate(briefPrompt(brief, with1press ? ctx!.text : undefined));
          const html = sanitizeHtml(out.html);
          const vp = viewportFor(brief);
          const imageUrl = await opts.render(html, {
            ...vp,
            key: `benchmark/${month}/${randomUUID()}.webp`,
          });
          await sql`
            update benchmark_runs set status = 'done', html = ${html}, image_url = ${imageUrl},
              input_tokens = ${out.inputTokens}, output_tokens = ${out.outputTokens},
              cost_cents = ${Math.ceil(out.costCents)}, duration_ms = ${Date.now() - started}
            where month = ${month} and model = ${p.model} and brief_slug = ${brief.slug} and with_1press = ${with1press}`;
          summary.created++;
          summary.costCents += out.costCents;
          log(
            `done ${p.model} ${brief.slug} ${with1press ? 'with' : 'without'} in ${Date.now() - started}ms`,
          );
        } catch (e) {
          summary.failed++;
          const msg = e instanceof Error ? e.message : String(e);
          await sql`
            update benchmark_runs set status = 'failed', error = ${msg.slice(0, 500)}
            where month = ${month} and model = ${p.model} and brief_slug = ${brief.slug} and with_1press = ${with1press}`;
          log(`failed ${p.model} ${brief.slug}: ${msg}`);
        }
      }
    }
  }
  return summary;
}

/** True when every brief has a done run for every provider in both conditions. */
export async function monthComplete(
  sql: Sql,
  month: string,
  models: string[],
  briefs: Brief[] = BRIEFS,
): Promise<boolean> {
  if (!models.length) return false;
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from benchmark_runs
    where month = ${month} and status = 'done' and model = any(${models})`;
  return (row?.n ?? 0) >= models.length * briefs.length * 2;
}
