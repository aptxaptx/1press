import type { Sql } from '@1press/db';
import type { DesignSystem, ScreenTags, StoredImage, Theme } from '../types';

/** Publish stage (section 21 step 6): apps, versions, screens and flows into Postgres. */

export interface AppInput {
  slug: string;
  name: string;
  url: string;
  description: string;
  category: string;
  platforms: string[];
  logoUrl?: string | null;
}

export async function upsertApp(sql: Sql, app: AppInput): Promise<string> {
  const origin = new URL(app.url).origin;
  const [row] = await sql<{ id: string }[]>`
    insert into public.apps (slug, name, url, description, category, platforms, logo_url, credit_name, credit_url, status)
    values (${app.slug}, ${app.name}, ${app.url}, ${app.description}, ${app.category}, ${app.platforms}, ${app.logoUrl ?? null},
            ${app.name}, ${origin}, 'published')
    on conflict (slug) do update set name = excluded.name, url = excluded.url, description = excluded.description,
      category = excluded.category, platforms = excluded.platforms,
      logo_url = coalesce(excluded.logo_url, public.apps.logo_url), updated_at = now()
    returning id`;
  return row!.id;
}

export async function createVersion(
  sql: Sql,
  appId: string,
  ds: DesignSystem,
  diffSummary: string | null = null,
): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into public.app_versions (app_id, design_system, diff_summary)
    values (${appId}, ${sql.json(ds as never)}, ${diffSummary}) returning id`;
  return row!.id;
}

export async function latestVersion(
  sql: Sql,
  appId: string,
): Promise<{ id: string; design_system: DesignSystem; captured_at: Date } | null> {
  const [row] = await sql<{ id: string; design_system: DesignSystem; captured_at: Date }[]>`
    select id, design_system, captured_at from public.app_versions where app_id = ${appId} order by captured_at desc limit 1`;
  return row ?? null;
}

export async function updateVersionSystem(
  sql: Sql,
  versionId: string,
  ds: DesignSystem,
): Promise<void> {
  await sql`update public.app_versions set design_system = ${sql.json(ds as never)}, updated_at = now() where id = ${versionId}`;
}

export interface ScreenInput {
  appId: string;
  versionId: string;
  pageUrl: string;
  viewport: number;
  theme: Theme;
  image: StoredImage;
  tags: ScreenTags;
  ocrText: string;
  colors: string[];
  tasteScore: number | null;
  /** Score stage output (P4-06); omitted fields keep their stored values. */
  score?: {
    marks: unknown[];
    route: 'reference' | 'library' | 'candidate';
    rubric?: Record<string, number> | null;
    rubricAvg?: number | null;
    rubricModel?: string | null;
    rubricNote?: string | null;
  };
  textEmbedding: number[] | null;
  imageEmbedding: number[] | null;
  status?: 'published' | 'draft';
  /** Pages without dark mode have one render whose theme label can flip on a redesign. */
  matchAnyTheme?: boolean;
  source?: 'explorer' | 'fixture';
}

const vec = (v: number[] | null): string | null =>
  v ? `[${v.map((x) => Number(x.toFixed(6))).join(',')}]` : null;

/**
 * Insert a screen, or update the app's current screen for the same page, viewport and theme in
 * place (keeping its id, so patterns, crops and videos stay attached) and move it to this version.
 */
export async function upsertScreen(sql: Sql, s: ScreenInput): Promise<string> {
  const [existing] = await sql<{ id: string }[]>`
    select id from public.screens where app_id = ${s.appId} and page_url = ${s.pageUrl}
      and viewport = ${s.viewport} ${s.matchAnyTheme ? sql`` : sql`and theme = ${s.theme}`} and superseded_at is null
    order by captured_at desc limit 1`;
  const thumb = s.image.thumbs[640] ?? s.image.thumbs[320] ?? s.image.url;
  const values = {
    screen_type: s.tags.screenType,
    title: s.tags.title,
    image_url: s.image.url,
    thumb_url: thumb,
    blur_data_url: s.image.blurDataUrl,
    width: s.image.width,
    height: s.image.height,
    ocr_text: s.ocrText,
    ui_elements: s.tags.uiElements,
    colors: s.colors,
    styles: s.tags.styles,
    alt_text: s.tags.altText,
    summary: s.tags.summary,
    tag_confidence: s.tags.confidence,
    taste_score: s.tasteScore,
    status: s.status ?? 'published',
    ...(s.score
      ? {
          taste_marks: sql.json(s.score.marks as never),
          score_route: s.score.route,
          ...(s.score.rubric !== undefined
            ? {
                rubric: s.score.rubric ? sql.json(s.score.rubric as never) : null,
                rubric_avg: s.score.rubricAvg ?? null,
                rubric_model: s.score.rubricModel ?? null,
                rubric_note: s.score.rubricNote ?? null,
              }
            : {}),
        }
      : {}),
  };
  if (existing) {
    await sql`update public.screens set ${sql(values)}, app_version_id = ${s.versionId}, theme = ${s.theme}, text_embedding = ${vec(s.textEmbedding)}::vector,
      image_embedding = ${vec(s.imageEmbedding)}::vector, captured_at = now(), updated_at = now() where id = ${existing.id}`;
    return existing.id;
  }
  const [row] = await sql<{ id: string }[]>`
    insert into public.screens ${sql({ ...values, app_id: s.appId, app_version_id: s.versionId, platform: 'web', viewport: s.viewport, theme: s.theme, page_url: s.pageUrl, source: s.source ?? 'explorer' })}
    returning id`;
  await sql`update public.screens set text_embedding = ${vec(s.textEmbedding)}::vector, image_embedding = ${vec(s.imageEmbedding)}::vector where id = ${row!.id}`;
  return row!.id;
}

export interface FlowInput {
  appId: string;
  slug: string;
  name: string;
  flowType: string;
  screenIds: string[];
  stepNotes: string[];
}

export async function upsertFlow(sql: Sql, f: FlowInput): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into public.flows (slug, app_id, name, flow_type, screen_ids, step_notes, status)
    values (${f.slug}, ${f.appId}, ${f.name}, ${f.flowType}, ${f.screenIds}, ${f.stepNotes}, 'published')
    on conflict (slug) do update set name = excluded.name, flow_type = excluded.flow_type, screen_ids = excluded.screen_ids,
      step_notes = excluded.step_notes, updated_at = now()
    returning id`;
  return row!.id;
}

/** Replace a screen's interaction videos (P4-03). */
export async function replaceScreenVideos(
  sql: Sql,
  screenId: string,
  clips: {
    kind: string;
    label: string;
    mp4: string;
    webm: string;
    poster: string;
    durationMs: number;
    bytes: number;
  }[],
): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`delete from public.screen_videos where screen_id = ${screenId}`;
    for (const [i, c] of clips.entries())
      await tx`insert into public.screen_videos ${tx({
        screen_id: screenId,
        kind: c.kind,
        label: c.label,
        mp4_url: c.mp4,
        webm_url: c.webm,
        poster_url: c.poster,
        duration_ms: c.durationMs,
        bytes: c.bytes,
        position: i,
      })}`;
  });
}
