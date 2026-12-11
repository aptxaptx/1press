/**
 * The press job (P2-03, P2-04, P2-05): capturing → scoring → reprinting → done, or failed with
 * a friendly message. Each transition updates presses.status and appends {status, at} to
 * presses.progress so the web page can stream it. Works for URL and screenshot presses; both
 * produce the same result shape.
 */
import sharp from 'sharp';
import { db, type Sql } from '@1press/db';
import {
  BUILTIN_TASTES,
  getBuiltinTaste,
  pressPrompt,
  sampleToFeatures,
  surpriseMe,
  systemToTaste,
  SURPRISE_ID,
  type PressOutline,
  type PressStatus,
  type StyleFeatures,
  type Taste,
  type TasteTokens,
} from '@1press/taste/press/index';
import {
  budgetState,
  DEFAULT_DAILY_AI_BUDGET_CENTS,
  startOfUtcDay,
} from '@1press/taste/press/limits';
import { topMarks } from '@1press/taste/press/score';
import { scoreSample } from '@1press/taste/rules';
import type { Mark, TasteResult } from '@1press/taste/sample';
import { AiError, callClaude, extractJson, isAiLive, MODELS, spentTodayCents } from './ai';
import { CaptureError, captureUrl, renderHtml, thumbJpeg } from './capture';
import { analyzeImage, normalizeMarks, uploadBeforeImages, UploadError } from './image-input';
import { extractOutline } from './outline';
import { generateReprint } from './reprint';
import { UnsafeUrlError, type Lookup } from './safe-url';
import { getFile, pressPaths, putFile } from './storage';

export const MAX_ATTEMPTS = 2;
export const RESULT_BASE_URL = 'https://1press.com/r/';

export interface PressRow {
  id: string;
  input_url: string | null;
  upload_url: string | null;
  input_kind: 'url' | 'upload';
  taste_id: string;
  status: PressStatus;
  attempts: number;
  started_at?: Date | string | null;
}

export interface RunOptions {
  sql?: Sql;
  lookup?: Lookup;
  log?: (msg: string, data?: Record<string, unknown>) => void;
}

export interface PressOutcome {
  id: string;
  status: PressStatus;
  error?: string;
  timings: Record<string, number>;
}

const defaultLog = (msg: string, data?: Record<string, unknown>) =>
  console.log(`[press] ${msg}`, data ? JSON.stringify(data) : '');

export async function setPressStatus(
  sql: Sql,
  id: string,
  status: PressStatus,
  extra?: { error?: string | null },
) {
  await sql`update public.presses set status = ${status},
      error = ${extra?.error ?? null},
      progress = progress || jsonb_build_array(jsonb_build_object('status', ${status}::text, 'at', now()))
    where id = ${id}`;
}

export function budgetCents(): number {
  const v = Number(process.env.PRESS_AI_BUDGET_CENTS);
  return Number.isFinite(v) && v >= 0 && process.env.PRESS_AI_BUDGET_CENTS !== undefined
    ? v
    : DEFAULT_DAILY_AI_BUDGET_CENTS;
}

/** Decide live AI or rules-only for the next job; raise the 80% alert once per UTC day. */
export async function checkBudget(sql: Sql, feature = 'press'): Promise<{ live: boolean }> {
  const live = isAiLive();
  const spent = live ? await spentTodayCents(sql, startOfUtcDay()) : 0;
  const state = budgetState(spent, budgetCents(), live);
  if (state.alert && live) {
    await sql`insert into public.budget_alerts (day, feature, spent_cents, budget_cents)
      values (${startOfUtcDay().toISOString().slice(0, 10)}, ${feature}, ${spent}, ${state.budgetCents})
      on conflict do nothing`;
    console.warn(
      `[press] AI budget alert: ${spent.toFixed(1)} of ${state.budgetCents} cents spent today`,
    );
  }
  return { live: state.mode === 'live' };
}

/** Resolve a taste id: builtin slug, system:<slug>, or surprise (best match for the page). */
export async function resolveTaste(
  sql: Sql,
  tasteId: string,
  features: StyleFeatures,
): Promise<Taste> {
  const builtin = getBuiltinTaste(tasteId);
  if (builtin) return builtin;
  if (tasteId.startsWith('system:')) {
    const slug = tasteId.slice('system:'.length);
    const [row] = await sql<
      {
        slug: string;
        name: string;
        description: string | null;
        tokens: unknown;
        credit_name: string | null;
      }[]
    >`select s.slug, s.name, s.description, v.tokens, p.name as credit_name
      from public.systems s
      join public.system_versions v on v.id = s.current_version_id
      left join public.profiles p on p.id = s.creator_id
      where s.slug = ${slug} and s.status = 'published' and s.visibility <> 'private'`;
    if (row) {
      return systemToTaste({
        slug: row.slug,
        name: row.name,
        description: row.description,
        creditName: row.credit_name,
        tokens: (row.tokens ?? {}) as Parameters<typeof systemToTaste>[0]['tokens'],
      });
    }
  }
  if (tasteId !== SURPRISE_ID) console.warn(`[press] unknown taste ${tasteId}, using surprise me`);
  return surpriseMe(features, BUILTIN_TASTES);
}

const PENALTY: Record<Mark['severity'], number> = { high: 12, medium: 7, low: 3 };

/** AI hierarchy and composition review of the desktop capture, folded in at 20% weight. */
async function reviewHierarchy(
  image: Buffer,
  result: TasteResult,
  opts: { refId: string; sql: Sql },
): Promise<{ result: TasteResult; costCents: number }> {
  const reply = await callClaude({
    feature: 'press_review',
    model: MODELS.strong,
    effort: 'low',
    maxTokens: 4000,
    refId: opts.refId,
    sql: opts.sql,
    content: [
      {
        type: 'image',
        source: { type: 'base64', media_type: 'image/jpeg', data: image.toString('base64') },
      },
      {
        type: 'text',
        text: `Review this page's hierarchy and composition only (the rule checker already covers type scale, color count, contrast and targets: ${result.marks.map((m) => m.rule).join(', ') || 'none'}). Reply with JSON only: {"marks": [{"rule": "hierarchy"|"composition", "severity": "high"|"medium"|"low", "title", "detail", "fix", "learn": "foundations/hierarchy"|"foundations/grids"}]}, at most 2 marks, empty if it works well.`,
      },
    ],
  });
  const marks = normalizeMarks(extractJson<{ marks?: unknown }>(reply.text).marks).slice(0, 2);
  const aiScore = Math.max(0, 100 - marks.reduce((s, m) => s + PENALTY[m.severity], 0));
  const score = Math.round(result.score * 0.8 + aiScore * 0.2);
  const order = { high: 0, medium: 1, low: 2 };
  const merged = [...result.marks, ...marks].sort((a, b) => order[a.severity] - order[b.severity]);
  return {
    result: { score, marks: merged, rules: { ...result.rules, ai_hierarchy: aiScore / 100 } },
    costCents: reply.costCents,
  };
}

function friendlyError(err: unknown): { message: string; retryable: boolean } {
  if (err instanceof CaptureError)
    return { message: err.friendly, retryable: !/redirected|press/i.test(err.friendly) };
  if (err instanceof UnsafeUrlError) return { message: err.message, retryable: false };
  if (err instanceof UploadError) return { message: err.message, retryable: false };
  if (err instanceof AiError)
    return { message: 'The press ran into a problem. Try again in a minute.', retryable: true };
  return {
    message: 'Something went wrong while pressing. Try again in a minute.',
    retryable: true,
  };
}

/** Run one press job end to end. Never throws; writes the outcome to the row. */
export async function runPress(row: PressRow, opts: RunOptions = {}): Promise<PressOutcome> {
  const sql = opts.sql ?? db();
  const log = opts.log ?? defaultLog;
  const t0 = Date.now();
  const timings: Record<string, number> = {};
  const lap = (k: string) => (timings[k] = Date.now() - t0);
  try {
    await setPressStatus(sql, row.id, 'capturing');
    const { live } = await checkBudget(sql);
    let costCents = 0;
    let result: TasteResult;
    let features: StyleFeatures;
    let outline: PressOutline;
    let mode: 'ai' | 'rules' = 'rules';
    const paths = pressPaths(row.id);
    let beforeUrl: string;
    let beforeMobileUrl: string | null = null;
    let beforeThumbUrl: string;

    if (row.input_kind === 'upload' || (!row.input_url && row.upload_url)) {
      if (!row.upload_url) throw new UploadError('No screenshot was uploaded.', 'corrupt');
      const bytes = await getFile(row.upload_url);
      const before = await uploadBeforeImages(bytes);
      beforeUrl = await putFile(paths.before, before.image);
      beforeThumbUrl = await putFile(paths.beforeThumb, await thumbJpeg(before.image));
      lap('capture');
      await setPressStatus(sql, row.id, 'scoring');
      const analysis = await analyzeImage(bytes, { live, refId: row.id, sql });
      result = analysis.result;
      features = analysis.features;
      outline = analysis.outline;
      costCents += analysis.costCents;
      if (analysis.mode === 'ai') mode = 'ai';
      lap('score');
    } else {
      if (!row.input_url) throw new UnsafeUrlError('No address to press.', 'invalid');
      const cap = await captureUrl(row.input_url, { lookup: opts.lookup });
      beforeUrl = await putFile(paths.before, cap.desktop);
      if (cap.mobile.length) beforeMobileUrl = await putFile(paths.beforeMobile, cap.mobile);
      beforeThumbUrl = await putFile(paths.beforeThumb, cap.thumb);
      lap('capture');
      log('captured', { id: row.id, ...cap.timings, blocked: cap.blockedRequests });
      await setPressStatus(sql, row.id, 'scoring');
      // Canonical rule ids and /learn slugs that resolve to real lessons (P1-12).
      result = scoreSample(cap.sample);
      if (live) {
        try {
          const reviewed = await reviewHierarchy(await thumbForReview(cap.desktop), result, {
            refId: row.id,
            sql,
          });
          result = reviewed.result;
          costCents += reviewed.costCents;
          mode = 'ai';
        } catch (err) {
          log('ai review skipped', { id: row.id, error: String(err) });
        }
      }
      features = sampleToFeatures(cap.sample);
      outline = extractOutline(cap.snapshot);
      lap('score');
    }

    const taste = await resolveTaste(sql, row.taste_id, features);
    const marks = topMarks(result, 5);
    await setPressStatus(sql, row.id, 'reprinting');
    const reprint = await generateReprint(outline, taste, { live, refId: row.id, sql });
    costCents += reprint.costCents;
    if (reprint.mode === 'ai') mode = 'ai';
    if (reprint.error)
      log('ai reprint fell back to template', { id: row.id, error: reprint.error });
    const rendered = await renderHtml(reprint.html, taste.tokens.scheme);
    const afterUrl = await putFile(paths.after, rendered.image);
    const afterThumbUrl = await putFile(paths.afterThumb, rendered.thumb);
    lap('reprint');

    const prompt = pressPrompt({
      taste,
      url: row.input_url,
      marks,
      resultUrl: `${RESULT_BASE_URL}${row.id}`,
    });
    const durationMs = Date.now() - t0;
    const tokens: TasteTokens = taste.tokens;
    await sql`update public.presses set
        status = 'done',
        error = null,
        taste_id = ${taste.id},
        score = ${Math.round(result.score)},
        marks = ${sql.json(marks as never)},
        tokens = ${sql.json(tokens as never)},
        prompt = ${prompt},
        outline = ${sql.json(outline as never)},
        before_url = ${beforeUrl},
        before_mobile_url = ${beforeMobileUrl},
        after_url = ${afterUrl},
        after_html = ${reprint.html},
        cards = ${sql.json({ beforeThumb: beforeThumbUrl, afterThumb: afterThumbUrl } as never)},
        mode = ${mode},
        cost_cents = ${Math.ceil(costCents)},
        duration_ms = ${durationMs},
        finished_at = now(),
        progress = progress || jsonb_build_array(jsonb_build_object('status', 'done', 'at', now()))
      where id = ${row.id}`;
    lap('total');
    log('done', {
      id: row.id,
      ms: timings,
      score: result.score,
      marks: marks.length,
      mode,
      taste: taste.id,
    });
    return { id: row.id, status: 'done', timings };
  } catch (err) {
    const { message, retryable } = friendlyError(err);
    const retry = retryable && row.attempts < MAX_ATTEMPTS;
    log(retry ? 'failed, will retry' : 'failed', {
      id: row.id,
      attempt: row.attempts,
      error: String(err),
    });
    const status: PressStatus = retry ? 'queued' : 'failed';
    await sql`update public.presses set status = ${status}, error = ${retry ? null : message},
        finished_at = ${retry ? null : new Date()}, duration_ms = ${Date.now() - t0},
        progress = progress || jsonb_build_array(jsonb_build_object('status', ${status}::text, 'at', now()))
      where id = ${row.id}`.catch((e) =>
      log('could not record failure', { id: row.id, error: String(e) }),
    );
    lap('total');
    return { id: row.id, status, error: message, timings };
  }
}

async function thumbForReview(desktop: Buffer): Promise<Buffer> {
  return sharp(desktop).resize({ width: 1200 }).jpeg({ quality: 80 }).toBuffer();
}
