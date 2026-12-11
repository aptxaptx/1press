/**
 * Taste DNA rows (/dna/[domain]): read, queue and a tolerant reader for the jsonb the worker
 * writes (palette, type, rhythm). Unknown shapes degrade to empty sections, never errors.
 */
import { db } from '@1press/db';

export type DnaStatus = 'queued' | 'capturing' | 'done' | 'failed';

export interface DnaRow {
  domain: string;
  status: DnaStatus;
  error: string | null;
  palette: unknown;
  type: unknown;
  rhythm: unknown;
  summary: string;
  score: number | null;
  taste_id: string | null;
  image_url: string | null;
  captured_at: Date | null;
  updated_at: Date;
}

/** Cards are fresh for 7 days; after that the page shows the old card and queues a refresh. */
export const DNA_FRESH_DAYS = 7;
/** A failed capture is retried at most once an hour. */
const FAILED_RETRY_MS = 60 * 60 * 1000;
/** Global guard against page views queueing endless captures. */
const MAX_NEW_PER_HOUR = 200;

export async function getDna(domain: string): Promise<DnaRow | null> {
  const [row] = (await db()`
    select domain, status, error, palette, type, rhythm, summary, score, taste_id, image_url,
      captured_at, updated_at
    from public.taste_dna where domain = ${domain}
  `) as unknown as DnaRow[];
  return row ?? null;
}

export function isFresh(row: DnaRow, now = Date.now()): boolean {
  return (
    row.status === 'done' &&
    !!row.captured_at &&
    now - new Date(row.captured_at).getTime() <= DNA_FRESH_DAYS * 86400 * 1000
  );
}

/**
 * Make sure a capture is queued when the card is missing, stale or failed long enough ago.
 * Returns the row as it stands afterwards.
 */
export async function ensureDna(domain: string): Promise<DnaRow | null> {
  const sql = db();
  const row = await getDna(domain);
  const now = Date.now();
  if (!row) {
    const [{ n } = { n: 0 }] = (await sql`
      select count(*)::int as n from public.taste_dna where created_at > now() - interval '1 hour'
    `) as unknown as { n: number }[];
    if (n >= MAX_NEW_PER_HOUR) return null;
    await sql`insert into public.taste_dna (domain) values (${domain}) on conflict (domain) do nothing`;
    return getDna(domain);
  }
  const staleDone = row.status === 'done' && !isFresh(row, now);
  const retryFailed =
    row.status === 'failed' && now - new Date(row.updated_at).getTime() > FAILED_RETRY_MS;
  if (staleDone || retryFailed) {
    // A stale card keeps its data and status until the worker replaces it; only the queue moves.
    await sql`
      update public.taste_dna set status = 'queued', error = null, attempts = 0
      where domain = ${domain} and status in ('done', 'failed')
    `;
    if (staleDone) return row;
    return getDna(domain);
  }
  return row;
}

/* ---------- tolerant readers ---------- */

export interface DnaSwatch {
  hex: string;
  label: string | null;
  share: number | null;
}
export interface DnaFont {
  family: string;
  role: string | null;
  weights: number[];
}
export interface DnaType {
  fonts: DnaFont[];
  sizes: number[];
  weights: number[];
}
export interface DnaRhythm {
  grid: number | null;
  radius: string | null;
  density: string | null;
  gap: number | null;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const nums = (v: unknown) =>
  Array.isArray(v) ? v.map(Number).filter((n) => Number.isFinite(n) && n > 0) : [];
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function readPalette(v: unknown): DnaSwatch[] {
  const list = Array.isArray(v)
    ? v
    : isObj(v)
      ? Object.entries(v).map(([label, hex]) => ({ label, hex }))
      : [];
  const out: DnaSwatch[] = [];
  for (const item of list) {
    if (typeof item === 'string' && HEX.test(item)) {
      out.push({ hex: item.toLowerCase(), label: null, share: null });
    } else if (isObj(item)) {
      const hex = str(item.hex) ?? str(item.color) ?? str(item.value);
      if (hex && HEX.test(hex))
        out.push({
          hex: hex.toLowerCase(),
          label: str(item.role) ?? str(item.label) ?? str(item.name),
          share: num(item.share) ?? num(item.weight),
        });
    }
  }
  return out.slice(0, 8);
}

function readFont(v: unknown, role: string | null): DnaFont | null {
  if (typeof v === 'string') return str(v) ? { family: v.trim(), role, weights: [] } : null;
  if (!isObj(v)) return null;
  const family = str(v.family) ?? str(v.name);
  if (!family) return null;
  const weights = nums(v.weights);
  const w = num(v.weight);
  return { family, role: str(v.role) ?? role, weights: w ? [w, ...weights] : weights };
}

export function readType(v: unknown): DnaType {
  if (!isObj(v)) return { fonts: [], sizes: [], weights: [] };
  const fonts: DnaFont[] = [];
  for (const role of ['head', 'heading', 'body', 'mono'] as const) {
    const f = readFont(v[role], role === 'heading' ? 'head' : role);
    if (f) fonts.push(f);
  }
  if (Array.isArray(v.families)) {
    for (const f of v.families) {
      const font = readFont(f, null);
      if (font && !fonts.some((x) => x.family === font.family)) fonts.push(font);
    }
  }
  const sizes = [...new Set(nums(v.sizes ?? v.scale))].sort((a, b) => a - b).slice(0, 8);
  return { fonts: fonts.slice(0, 3), sizes, weights: [...new Set(nums(v.weights))].sort() };
}

export function readRhythm(v: unknown): DnaRhythm {
  if (!isObj(v)) return { grid: null, radius: null, density: null, gap: null };
  let radius: string | null = null;
  if (typeof v.radius === 'number') radius = `${v.radius}px`;
  else if (isObj(v.radius)) {
    const parts = Object.entries(v.radius)
      .filter(([, r]) => typeof r === 'number')
      .map(([k, r]) => `${r}px ${k}`);
    radius = parts.length ? parts.join(', ') : null;
  } else radius = str(v.radius);
  return {
    grid: num(v.grid),
    radius,
    density: str(v.density),
    gap: num(v.gap) ?? num(v.spacing),
  };
}

/* ---------- API card (browser extension, P7-08) ---------- */

export interface DnaCard {
  summary: string;
  score: number | null;
  palette: DnaSwatch[];
  type: DnaType;
  rhythm: DnaRhythm;
  taste: { id: string; label: string } | null;
  captured_at: string | null;
}

/** The card the extension shows; null until a capture has finished at least once. */
export function dnaCard(
  row: DnaRow,
  tasteLabel: (id: string) => string | undefined,
): DnaCard | null {
  if (!row.captured_at) return null;
  const label = row.taste_id ? tasteLabel(row.taste_id) : undefined;
  return {
    summary: row.summary,
    score: row.score,
    palette: readPalette(row.palette),
    type: readType(row.type),
    rhythm: readRhythm(row.rhythm),
    taste: row.taste_id && label ? { id: row.taste_id, label } : null,
    captured_at: new Date(row.captured_at).toISOString(),
  };
}

/** The latest finished Taste DNA cards, for "Recent cards" on /dna. */
export async function recentDna(limit = 12): Promise<Pick<DnaRow, 'domain' | 'summary'>[]> {
  return (await db()`
    select domain, summary from public.taste_dna
    where status = 'done' or captured_at is not null
    order by coalesce(captured_at, updated_at) desc limit ${limit}
  `) as unknown as Pick<DnaRow, 'domain' | 'summary'>[];
}
