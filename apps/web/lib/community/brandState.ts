/**
 * Brand builder state shared by the server actions and the browser (P10-01 to P10-03).
 * Client-safe: imports only the pure generators, so the refine preview runs locally and the
 * server rebuilds the exact same brand from the same (brief, pick colors, variants, sliders).
 */
import {
  BRIEF_LIMITS,
  generateBrand,
  normalizeSliders,
  validateBrief,
  type Brand,
  type BrandPart,
  type Sliders,
  type Variants,
} from '@1press/community/brand/index';

export type { Brand, BrandPart, Sliders, Variants };

/** Brief as typed in the form. Stored raw in brands.brief so half-finished drafts survive. */
export interface DraftBrief {
  name: string;
  whatItDoes: string;
  audience: string;
  /** Three feel words, comma or space separated. */
  feel: string;
  /** Competitors to avoid, comma separated. */
  avoid: string;
  /** Optional brand color, #rrggbb. */
  color: string;
}

export const EMPTY_BRIEF: DraftBrief = {
  name: '',
  whatItDoes: '',
  audience: '',
  feel: '',
  avoid: '',
  color: '',
};

export const PICKS_MIN = 5;
export const PICKS_MAX = 10;

/** Generous raw caps; validateBrief enforces the real limits at generate time. */
const RAW_CAPS: Record<keyof DraftBrief, number> = {
  name: BRIEF_LIMITS.name * 2,
  whatItDoes: BRIEF_LIMITS.whatItDoes * 2,
  audience: BRIEF_LIMITS.audience * 2,
  feel: 120,
  avoid: BRIEF_LIMITS.avoid * BRIEF_LIMITS.avoidLength,
  color: 16,
};

export const BRIEF_FIELDS = Object.keys(RAW_CAPS) as (keyof DraftBrief)[];

/** Coerce untrusted JSON (DB row or action input) into a draft brief. */
export function toDraftBrief(input: unknown): DraftBrief {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out = { ...EMPTY_BRIEF };
  for (const k of BRIEF_FIELDS) {
    const v = o[k];
    const s =
      typeof v === 'string'
        ? v
        : Array.isArray(v)
          ? v.filter((x) => typeof x === 'string').join(', ')
          : '';
    out[k] = s.slice(0, RAW_CAPS[k]);
  }
  return out;
}

export function toVariants(input: unknown): Variants {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const n = (x: unknown) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.min(9999, Math.max(0, Math.floor(x))) : 0;
  return {
    palette: n(o.palette),
    type: n(o.type),
    logo: n(o.logo),
    voice: n(o.voice),
  };
}

export function toSliders(input: unknown): Sliders {
  const o = (input && typeof input === 'object' ? input : {}) as Partial<Sliders>;
  const s = normalizeSliders(o);
  // Two decimals are plenty for a slider and keep stored JSON stable.
  const r = (x: number) => Math.round(x * 100) / 100;
  return { warmCool: r(s.warmCool), denseAiry: r(s.denseAiry), sharpRound: r(s.sharpRound) };
}

export function briefErrors(draft: DraftBrief): string[] {
  const r = validateBrief(draft);
  return r.ok ? [] : r.errors;
}

export function picksError(count: number): string | null {
  if (count < PICKS_MIN) return `Pick at least ${PICKS_MIN} (${count} so far).`;
  if (count > PICKS_MAX) return `Pick at most ${PICKS_MAX}.`;
  return null;
}

export interface BrandInputs {
  brief: DraftBrief;
  pickIds: string[];
  pickColors: string[];
  variants: Variants;
  sliders: Sliders;
}

/** Build the full brand, or null when the brief does not validate. Pure and fast. */
export function buildBrand(input: BrandInputs): Brand | null {
  const r = validateBrief(input.brief);
  if (!r.ok) return null;
  return generateBrand(
    r.brief,
    { ids: input.pickIds, colors: input.pickColors },
    { variants: input.variants, sliders: input.sliders },
  );
}

/** Pull #rrggbb colors out of any token JSON, in order, without duplicates. */
export function extractHexes(json: unknown, max = 8): string[] {
  const out: string[] = [];
  const seen = new Set<unknown>();
  const walk = (v: unknown, depth: number) => {
    if (out.length >= max || depth > 6 || v == null) return;
    if (typeof v === 'string') {
      const m = /^#([0-9a-f]{6})$/i.exec(v.trim());
      if (m) {
        const hex = `#${m[1]!.toLowerCase()}`;
        if (!out.includes(hex)) out.push(hex);
      }
      return;
    }
    if (typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    for (const x of Array.isArray(v) ? v : Object.values(v)) walk(x, depth + 1);
  };
  walk(json, 0);
  return out;
}

/** Pick colors in pick order: up to 4 per pick, no duplicates, 40 at most. Same on both sides. */
export function colorsFromOptions(
  ids: string[],
  options: { id: string; colors: string[] }[],
): { ids: string[]; colors: string[] } {
  const byId = new Map(options.map((o) => [o.id, o]));
  const kept = ids.filter((id) => byId.has(id));
  const colors: string[] = [];
  for (const id of kept) {
    for (const c of byId.get(id)!.colors.slice(0, 4)) if (!colors.includes(c)) colors.push(c);
  }
  return { ids: kept, colors: colors.slice(0, 40) };
}
