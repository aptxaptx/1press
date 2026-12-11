import { createHash, randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Sql } from '@1press/db';
import {
  decodePng,
  extractPalette,
  guessTags,
  IMAGE_EXT,
  imageInfo,
  mockPalette,
  slugify,
  STUDIO_SCREEN_TYPES,
  tokensFromPalette,
  type StudioTokens,
  type WhyPoint,
} from '@1press/community/studio';
import { mediaUrl } from '@/lib/media';

/** Same root as lib/media.ts, so /media/<key> serves what the studio writes. */
const STORAGE_ROOT = path.resolve(
  /*turbopackIgnore: true*/ process.env.STORAGE_DIR ??
    path.join(process.cwd(), '..', '..', 'storage'),
);

export interface StoredImage {
  imageUrl: string;
  width: number;
  height: number;
  tokens: StudioTokens;
}

/**
 * Store an uploaded screenshot as-is under storage/studio/<uid>/<sha256>.<ext> (sharp is not a
 * dependency of the web app, so no re-encoding) and measure its palette. PNGs are measured from
 * pixels; other formats get a mock palette flagged in the tokens.
 */
export async function storeStudioImage(
  userId: string,
  bytes: Uint8Array,
): Promise<StoredImage | null> {
  const info = imageInfo(bytes);
  if (!info) return null;
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  const key = `studio/${userId}/${hash}${IMAGE_EXT[info.format]}`;
  const file = path.join(/*turbopackIgnore: true*/ STORAGE_ROOT, ...key.split('/'));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  const px = info.format === 'png' ? decodePng(bytes) : null;
  const palette = px ? extractPalette(px) : [];
  const tokens = palette.length
    ? tokensFromPalette(palette, false)
    : tokensFromPalette(mockPalette(hash), true);
  return { imageUrl: mediaUrl(key), width: info.width, height: info.height, tokens };
}

/** Escape text for an SVG data URI. */
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * URL drafts: live capture belongs to the Explorer and Press workers (sections 12 and 21). Until a
 * worker captures the page, the draft shows a placeholder card in the page's guessed palette.
 * Mocked behind ONEPRESS_STUDIO_CAPTURE (unset: placeholder; set: reserved for the worker hook).
 */
export function placeholderForUrl(url: string): StoredImage {
  const tokens = tokensFromPalette(mockPalette(url), true);
  const c = tokens.colors;
  const host = new URL(url).host;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" width="1440" height="900"><rect width="1440" height="900" fill="${c.canvas}"/><rect x="120" y="120" width="1200" height="660" rx="24" fill="${c.surface ?? c.canvas}" stroke="${c.muted ?? c.ink}" stroke-opacity="0.3"/><rect x="200" y="220" width="420" height="40" rx="20" fill="${c.ink}"/><rect x="200" y="300" width="620" height="18" rx="9" fill="${c.muted ?? c.ink}" fill-opacity="0.5"/><rect x="200" y="660" width="200" height="56" rx="28" fill="${c.accent ?? c.ink}"/><text x="200" y="180" font-family="sans-serif" font-size="28" fill="${c.ink}">${esc(host)} · waiting for capture</text></svg>`;
  return {
    imageUrl: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    width: 1440,
    height: 900,
    tokens,
  };
}

/** Validate a public http(s) URL for a URL draft; null when it is not acceptable. */
export function publicUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.includes(':') ||
      !host.includes('.')
    )
      return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function newPatternSlug(title: string): string {
  return `${slugify(title).slice(0, 50).replace(/-+$/, '')}-${randomBytes(3).toString('hex')}`;
}

export interface NewDraft {
  title: string;
  image: StoredImage;
  pageUrl: string | null;
  hint: string;
}

/**
 * Create the screen and draft pattern as the creator (RLS: screens_creator_insert and
 * patterns_creator_insert). Returns the pattern id.
 */
export async function createDraft(sql: Sql, userId: string, d: NewDraft): Promise<string> {
  const [row] = await sql<{ app: string }[]>`select studio_app() as app`;
  const app = row!.app;
  const tags = guessTags(d.hint, d.image.tokens);
  const [screen] = await sql<{ id: string }[]>`
    insert into screens (app_id, image_url, width, height, screen_type, title, page_url, colors, styles,
      ui_elements, theme, source, status, created_by, tag_confidence)
    values (${app}, ${d.image.imageUrl}, ${d.image.width}, ${d.image.height}, ${tags.screenType}, ${d.title},
      ${d.pageUrl}, ${tags.colors}, ${tags.styles}, ${tags.uiElements}, ${d.image.tokens.theme}, 'creator',
      'draft', ${userId}, 0.5)
    returning id`;
  const [pattern] = await sql<{ id: string }[]>`
    insert into patterns (slug, screen_id, creator_id, title, tokens, prompt, why, status)
    values (${newPatternSlug(d.title)}, ${screen!.id}, ${userId}, ${d.title}, ${sql.json(d.image.tokens as never)},
      '', '[]'::jsonb, 'draft')
    returning id`;
  return pattern!.id;
}

/** Named colors a creator edits for a pattern. */
export const COLOR_ROLES = ['canvas', 'surface', 'ink', 'muted', 'accent'] as const;

export interface StudioPattern {
  id: string;
  creatorId: string | null;
  slug: string;
  title: string;
  summary: string | null;
  status: string;
  reviewNote: string | null;
  prompt: string;
  why: WhyPoint[];
  tokens: Partial<StudioTokens>;
  updatedAt: Date;
  screenId: string;
  imageUrl: string;
  width: number;
  height: number;
  screenType: string | null;
  uiElements: string[];
  styles: string[];
  pageUrl: string | null;
  screenStatus: string;
  creatorHandle: string | null;
  creatorName: string | null;
}

const PATTERN_COLUMNS = (sql: Sql) => sql`
  p.id, p.creator_id as "creatorId", p.slug, p.title, p.summary, p.status, p.review_note as "reviewNote", p.prompt, p.why, p.tokens,
  p.updated_at as "updatedAt", s.id as "screenId", s.image_url as "imageUrl", s.width, s.height,
  s.screen_type as "screenType", s.ui_elements as "uiElements", s.styles, s.page_url as "pageUrl",
  s.status as "screenStatus", pr.handle as "creatorHandle", coalesce(pr.name, pr.handle) as "creatorName"`;

/** The signed-in creator's patterns, newest first (RLS limits drafts to their owner). */
export function myPatterns(sql: Sql, userId: string): Promise<StudioPattern[]> {
  return sql<StudioPattern[]>`
    select ${PATTERN_COLUMNS(sql)}
    from patterns p join screens s on s.id = p.screen_id left join profiles pr on pr.id = p.creator_id
    where p.creator_id = ${userId}
    order by p.updated_at desc limit 200`;
}

export async function patternById(sql: Sql, id: string): Promise<StudioPattern | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await sql<StudioPattern[]>`
    select ${PATTERN_COLUMNS(sql)}
    from patterns p join screens s on s.id = p.screen_id left join profiles pr on pr.id = p.creator_id
    where p.id = ${id}`;
  return rows[0] ?? null;
}

/** Patterns waiting for a curator, oldest first. */
export function reviewQueue(sql: Sql): Promise<StudioPattern[]> {
  return sql<StudioPattern[]>`
    select ${PATTERN_COLUMNS(sql)}
    from patterns p join screens s on s.id = p.screen_id left join profiles pr on pr.id = p.creator_id
    where p.status = 'review'
    order by p.updated_at limit 100`;
}

/** Screen types for the select: the taxonomy table when it has rows, else the studio list. */
export async function screenTypes(sql: Sql): Promise<{ slug: string; name: string }[]> {
  const rows = await sql<{ slug: string; name: string }[]>`
    select slug, name from taxonomy where kind = 'screen_type' order by name`;
  if (rows.length) return rows;
  return STUDIO_SCREEN_TYPES.map((slug) => ({
    slug,
    name: slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
  }));
}

export interface SystemInReview {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  ownerHandle: string | null;
  forkedFrom: string | null;
  version: number | null;
  colors: Record<string, string>;
  rules: string[];
}

/** Design systems waiting for a curator (section 19), with the colors of their current version. */
export function systemReviewQueue(sql: Sql): Promise<SystemInReview[]> {
  return sql<SystemInReview[]>`
    select s.id, s.slug, s.name, s.description, pr.handle as "ownerHandle",
      o.name as "forkedFrom", v.version,
      coalesce(v.tokens -> 'color' -> 'light', '{}'::jsonb) as colors,
      coalesce(v.rules, '[]'::jsonb) as rules
    from systems s
    left join system_versions v on v.id = s.current_version_id
    left join profiles pr on pr.id = s.owner_id
    left join systems o on o.id = s.forked_from
    where s.status = 'review'
    order by s.updated_at limit 100`;
}
