/**
 * Brand builder brief (section 20, step 1): product name, what it does, audience,
 * three words for the feel and competitors to avoid looking like.
 */

export interface Brief {
  /** Product name, 1 to 40 characters. */
  name: string;
  /** What the product does, one or two sentences. */
  whatItDoes: string;
  /** Who it is for. */
  audience: string;
  /** Exactly three lowercase feel words, e.g. ["calm", "precise", "friendly"]. */
  feel: string[];
  /** Competitors to avoid looking like (names or domains), up to 5. */
  avoid: string[];
  /** Optional brand color as #rrggbb; when missing the palette seed comes from the feel words. */
  color?: string;
}

export type BriefResult = { ok: true; brief: Brief } | { ok: false; errors: string[] };

export const BRIEF_LIMITS = {
  name: 40,
  whatItDoes: 280,
  audience: 140,
  feelWords: 3,
  feelWordLength: 24,
  avoid: 5,
  avoidLength: 80,
} as const;

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const FEEL_WORD = /^[a-z][a-z-]*$/;

function str(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** Normalize a hex color to lowercase #rrggbb, or null when invalid. */
export function normalizeHexColor(input: string): string | null {
  const m = HEX.exec(input.trim());
  if (!m || !m[1]) return null;
  let hex = m[1].toLowerCase();
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  return `#${hex}`;
}

/** Split and normalize feel words from an array or a comma or space separated string. */
export function normalizeFeel(input: unknown): string[] {
  const raw = Array.isArray(input)
    ? input.map(str)
    : str(input)
        .split(/[,\s]+/)
        .map((w) => w.trim());
  const out: string[] = [];
  for (const w of raw) {
    const word = w.toLowerCase();
    if (word && !out.includes(word)) out.push(word);
  }
  return out;
}

/** Validate and normalize an untrusted brief (form or JSON input). */
export function validateBrief(input: unknown): BriefResult {
  const errors: string[] = [];
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const name = str(o.name);
  if (!name) errors.push('Add a product name.');
  else if (name.length > BRIEF_LIMITS.name)
    errors.push(`Keep the name under ${BRIEF_LIMITS.name} characters.`);

  const whatItDoes = str(o.whatItDoes);
  if (!whatItDoes) errors.push('Say what the product does.');
  else if (whatItDoes.length > BRIEF_LIMITS.whatItDoes)
    errors.push(`Keep what it does under ${BRIEF_LIMITS.whatItDoes} characters.`);

  const audience = str(o.audience);
  if (!audience) errors.push('Say who it is for.');
  else if (audience.length > BRIEF_LIMITS.audience)
    errors.push(`Keep the audience under ${BRIEF_LIMITS.audience} characters.`);

  const feel = normalizeFeel(o.feel);
  if (feel.length !== BRIEF_LIMITS.feelWords) errors.push('Pick exactly three words for the feel.');
  for (const w of feel) {
    if (w.length > BRIEF_LIMITS.feelWordLength || !FEEL_WORD.test(w)) {
      errors.push(`"${w}" is not a single word.`);
    }
  }

  const avoidRaw = Array.isArray(o.avoid) ? o.avoid : str(o.avoid) ? str(o.avoid).split(',') : [];
  const avoid = avoidRaw.map(str).filter(Boolean);
  if (avoid.length > BRIEF_LIMITS.avoid)
    errors.push(`List at most ${BRIEF_LIMITS.avoid} competitors.`);
  if (avoid.some((a) => a.length > BRIEF_LIMITS.avoidLength))
    errors.push('Keep competitor names short.');

  let color: string | undefined;
  const colorRaw = str(o.color);
  if (colorRaw) {
    const hex = normalizeHexColor(colorRaw);
    if (!hex) errors.push('Use a hex color like #5b45e0.');
    else color = hex;
  }

  if (errors.length) return { ok: false, errors };
  const brief: Brief = { name, whatItDoes, audience, feel, avoid };
  if (color) brief.color = color;
  return { ok: true, brief };
}
