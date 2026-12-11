import { readFileSync } from 'node:fs';
import type { Sql } from '@1press/db';
import type { DesignSystem } from '../types';
import { buildPrompt, buildVariants, PROMPT_TOOLS, type PatternTokens } from './prompt-stub';

/**
 * P1-18: the first curated patterns. Curated entries live in patterns.json (written by a curator
 * from the captured screens); this module validates them, derives tokens from the app's captured
 * design system, builds the prompt and its tool variants, and upserts them by slug.
 */

export const RUBRIC_KEYS = [
  'hierarchy',
  'composition',
  'typography',
  'color',
  'copy',
  'craft',
  'originality',
] as const;
export type Rubric = Record<(typeof RUBRIC_KEYS)[number], number>;

/** Lesson slugs under /learn that why points may link to (tools lane, P8). */
export const PRINCIPLES = [
  'visual-hierarchy',
  'typography',
  'color',
  'spacing',
  'grids',
  'gestalt',
  'heuristics',
  'laws-of-ux',
  'states',
  'feedback',
  'forms',
  'accessibility',
  'web',
  'chat-ui',
  'ai-default-look',
  'dieter-rams',
  'swiss-style',
] as const;

export interface CuratedPattern {
  app: string;
  pageUrl: string;
  theme: 'light' | 'dark';
  slug: string;
  title: string;
  summary: string;
  screenType: string;
  structure: string[];
  why: { title: string; body: string; principle: string }[];
  rubric: Rubric;
  featured: boolean;
  /** Fractions (0..1) of the full screenshot's width and height (D-engine-14). */
  callouts: { x: number; y: number; label: string }[];
}

export const FEATURED_MIN_AVG = 4;
export const PATTERN_MIN_AVG = 3.5;
const HYPE =
  /\b(stunning|seamless(ly)?|elevate[sd]?|sleek|revolutionary|game[- ]chang\w*|cutting[- ]edge|world[- ]class|best[- ]in[- ]class|beautiful(ly)?)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;

export const rubricAvg = (r: Rubric) =>
  Math.round((RUBRIC_KEYS.reduce((a, k) => a + r[k], 0) / RUBRIC_KEYS.length) * 100) / 100;

/** Section 5 checks for one curated pattern. Returns a list of problems (empty = valid). */
export function validatePattern(p: CuratedPattern): string[] {
  const e: string[] = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug))
    e.push('slug must be lowercase words joined by hyphens');
  if (!p.slug.startsWith(`${p.app}-`)) e.push('slug must start with the app slug');
  if (!p.title || p.title.length > 70) e.push('title required, at most 70 chars');
  if (!p.summary || p.summary.length > 160) e.push('summary required, at most 160 chars');
  if (p.structure.length < 4 || p.structure.length > 8) e.push('structure needs 4 to 8 steps');
  if (p.why.length < 3 || p.why.length > 5) e.push('why needs 3 to 5 points');
  for (const w of p.why) {
    if (!w.title || !w.body) e.push('why point needs a title and body');
    if (!(PRINCIPLES as readonly string[]).includes(w.principle))
      e.push(`unknown principle "${w.principle}"`);
  }
  for (const k of RUBRIC_KEYS) {
    const v = p.rubric?.[k];
    if (!Number.isInteger(v) || v < 1 || v > 5) e.push(`rubric.${k} must be an integer 1 to 5`);
  }
  if (!e.some((x) => x.startsWith('rubric'))) {
    const avg = rubricAvg(p.rubric);
    if (avg < PATTERN_MIN_AVG) e.push(`rubric average ${avg} under ${PATTERN_MIN_AVG}`);
    if (p.featured && avg < FEATURED_MIN_AVG) e.push(`featured with rubric average ${avg}`);
  }
  if (p.featured && p.callouts.length !== 3) e.push('featured patterns need exactly 3 callouts');
  if (!p.featured && p.callouts.length) e.push('only featured patterns carry callouts');
  for (const c of p.callouts) {
    if (!(c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1)) e.push('callout outside the image');
    if (!c.label || c.label.length > 60) e.push('callout label required, at most 60 chars');
  }
  const text = [
    p.title,
    p.summary,
    ...p.structure,
    ...p.why.flatMap((w) => [w.title, w.body]),
    ...p.callouts.map((c) => c.label),
  ].join(' ');
  if (HYPE.test(text)) e.push(`hype word: ${HYPE.exec(text)![0]}`);
  if (EMOJI.test(text)) e.push('emoji in copy');
  return e;
}

export function readCurated(file = new URL('./patterns.json', import.meta.url)): CuratedPattern[] {
  return JSON.parse(readFileSync(file, 'utf8')) as CuratedPattern[];
}

const quote = (f: string) => (/[\s]/.test(f) && !/^["']/.test(f) ? `"${f}"` : f);
const fontStack = (family: string | undefined, fallback: string) =>
  family ? `${quote(family)}, ${fallback}` : fallback;

/** Pattern tokens from the app version's captured design system. */
export function tokensFromDesignSystem(ds: DesignSystem): PatternTokens {
  const pick = (role: DesignSystem['palette'][number]['role']) =>
    ds.palette.filter((p) => p.role === role).sort((a, b) => b.share - a.share)[0]?.hex;
  const colors: Record<string, string> = {};
  for (const [name, role] of [
    ['bg', 'background'],
    ['surface', 'surface'],
    ['text', 'text'],
    ['muted', 'muted'],
    ['accent', 'accent'],
    ['line', 'border'],
  ] as const) {
    const hex = pick(role);
    if (hex) colors[name] = hex;
  }
  const font = (role: 'heading' | 'body' | 'mono') =>
    ds.fonts.filter((f) => f.role === role).sort((a, b) => b.share - a.share)[0]?.family;
  const body = font('body');
  // Most-used text sizes (under 20px) plus most-used heading sizes, about 6 in all.
  const byUse = [...ds.typeScale].sort((a, b) => b.count - a.count);
  const sizes = [
    ...byUse.filter((s) => s.size < 20).slice(0, 3),
    ...byUse.filter((s) => s.size >= 20).slice(0, 3),
  ]
    .map((s) => s.size)
    .sort((a, b) => a - b);
  // Spacing on the grid only: hairline values (1 to 3px) are borders, not spacing.
  const base = ds.spacing.base ?? 4;
  const onGrid = [...new Set(ds.spacing.values)].filter((v) => v >= 4 && v % 4 === 0);
  const spacing = onGrid.length
    ? onGrid.sort((a, b) => a - b).slice(0, 8)
    : [1, 2, 4, 6, 8, 12].map((m) => m * base);
  const mono = font('mono');
  return {
    colors,
    fonts: {
      heading: fontStack(font('heading') ?? body, 'system-ui, sans-serif'),
      body: fontStack(body, 'system-ui, sans-serif'),
      ...(mono ? { mono: fontStack(mono, 'ui-monospace, monospace') } : {}),
    },
    typeScale: sizes.length ? sizes : [14, 16, 20, 28, 40],
    spacing,
    radius: [...new Set(ds.radius)].sort((a, b) => a - b).slice(0, 4),
    ...(ds.shadows[0] ? { shadow: ds.shadows[0] } : {}),
  };
}

export interface LoadResult {
  upserted: string[];
  missingScreens: string[];
}

/** Upsert curated patterns as published (featured ones with featured_at), matched to their screens. */
export async function loadPatterns(sql: Sql, curated: CuratedPattern[]): Promise<LoadResult> {
  const res: LoadResult = { upserted: [], missingScreens: [] };
  for (const p of curated) {
    const problems = validatePattern(p);
    if (problems.length) throw new Error(`${p.slug}: ${problems.join('; ')}`);
    const [row] = await sql<{ id: string; name: string; ds: DesignSystem | null }[]>`
      select s.id, a.name, v.design_system as ds
      from public.screens s
      join public.apps a on a.id = s.app_id
      left join public.app_versions v on v.id = s.app_version_id
      where a.slug = ${p.app} and s.page_url = ${p.pageUrl} and s.viewport = 1440 and s.theme = ${p.theme}
      order by s.captured_at desc limit 1`;
    if (!row) {
      res.missingScreens.push(p.slug);
      continue;
    }
    const tokens = row.ds
      ? tokensFromDesignSystem(row.ds)
      : {
          colors: {},
          fonts: { heading: 'system-ui', body: 'system-ui' },
          typeScale: [],
          spacing: [],
          radius: [],
        };
    const input = {
      slug: p.slug,
      title: p.title,
      appName: row.name,
      screenType: p.screenType,
      tokens,
      why: p.why,
      structure: p.structure,
    };
    const values = {
      slug: p.slug,
      screen_id: row.id,
      title: p.title,
      summary: p.summary,
      tokens: sql.json(tokens as never),
      prompt: buildPrompt(input),
      prompt_variants: sql.json(buildVariants(input) as never),
      why: sql.json(p.why as never),
      callouts: sql.json(p.callouts as never),
      rubric: sql.json(p.rubric as never),
      rubric_avg: rubricAvg(p.rubric),
      status: 'published',
    };
    await sql`
      insert into public.patterns ${sql(values)}
      on conflict (slug) do update set
        screen_id = excluded.screen_id, title = excluded.title, summary = excluded.summary,
        tokens = excluded.tokens, prompt = excluded.prompt, prompt_variants = excluded.prompt_variants,
        why = excluded.why, callouts = excluded.callouts, rubric = excluded.rubric,
        rubric_avg = excluded.rubric_avg, status = excluded.status, updated_at = now()`;
    await sql`update public.patterns set featured_at = ${p.featured ? sql`coalesce(featured_at, now())` : null}
      where slug = ${p.slug}`;
    // The screen's own type follows the curator's correction.
    await sql`update public.screens set screen_type = ${p.screenType} where id = ${row.id}`;
    res.upserted.push(p.slug);
  }
  return res;
}

export { PROMPT_TOOLS };
