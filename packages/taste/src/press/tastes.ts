/**
 * Built-in tastes for Press my app (CLAUDE.md section 12): token sets in the spirit of Linear,
 * Stripe, Things and Arc. They are our own readings of each product's public look, credited and
 * labeled "inspired by"; no logos, no proprietary fonts (free or system font stacks only).
 * Any published design system can also be a taste (systemToTaste).
 */
import { contrastRatio, parseColor } from '../color';
import { tasteVector } from './surprise';
import type { Taste, TasteFont, TastePalette, TasteTokens } from './types';

type TasteSeed = Omit<Taste, 'vector' | 'masterPrompt' | 'kind' | 'label' | 'credit'> & {
  label?: string;
};

const SYSTEM_SANS = "Inter, 'Helvetica Neue', Arial, ui-sans-serif, system-ui, sans-serif";
const APPLE_SANS =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', ui-sans-serif, system-ui, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace";

const linear: TasteSeed = {
  id: 'linear',
  name: 'Linear',
  summary:
    'Dark, dense and exact: quiet grays, one cool violet accent, tight type and hairline borders.',
  traits: ['dark', 'precise', 'dense', 'quiet', 'fast'],
  inspiredBy: { name: 'Linear', url: 'https://linear.app' },
  tokens: {
    scheme: 'dark',
    color: {
      dark: {
        canvas: '#0f1011',
        surface: '#17181b',
        ink: '#ededf0',
        muted: '#9a9ba3',
        line: '#26272b',
        accent: '#635fdc',
        onAccent: '#ffffff',
        accentSoft: '#1f1e3a',
        success: '#4cb782',
        warning: '#e2a336',
        danger: '#eb5757',
      },
      light: {
        canvas: '#fbfbfc',
        surface: '#ffffff',
        ink: '#1b1c1f',
        muted: '#5f616b',
        line: '#e6e6ea',
        accent: '#5e5ad6',
        onAccent: '#ffffff',
        accentSoft: '#eeedfc',
        success: '#2f8a5b',
        warning: '#a86a0c',
        danger: '#c9372c',
      },
    },
    type: {
      head: { family: SYSTEM_SANS, weight: 600, tracking: -0.02 },
      body: { family: SYSTEM_SANS, weight: 400, tracking: -0.005 },
      mono: MONO,
      scale: [13, 15, 20, 32, 56],
      leading: { body: 1.55, head: 1.08 },
    },
    space: { grid: 4, section: 96, gap: 16 },
    radius: { control: 6, card: 10, pill: false },
    shadow: { float: '0 0 0 1px rgb(255 255 255 / 0.06), 0 8px 24px rgb(0 0 0 / 0.4)' },
    motion: { duration: 160, easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
    density: 'compact',
  },
};

const stripe: TasteSeed = {
  id: 'stripe',
  name: 'Stripe',
  summary:
    'Bright and confident: crisp white surfaces, deep navy text, a saturated indigo accent and generous rhythm.',
  traits: ['confident', 'polished', 'technical', 'bright'],
  inspiredBy: { name: 'Stripe', url: 'https://stripe.com' },
  tokens: {
    scheme: 'light',
    color: {
      light: {
        canvas: '#f6f9fc',
        surface: '#ffffff',
        ink: '#0a2540',
        muted: '#425466',
        line: '#e3e8ee',
        accent: '#5b4ff5',
        onAccent: '#ffffff',
        accentSoft: '#eceafe',
        success: '#0e7a4f',
        warning: '#a35c00',
        danger: '#c0362c',
      },
      dark: {
        canvas: '#0a2540',
        surface: '#11314f',
        ink: '#f6f9fc',
        muted: '#adbdcc',
        line: '#1f4566',
        accent: '#8f86ff',
        onAccent: '#0a2540',
        accentSoft: '#232d6b',
        success: '#3ccb8c',
        warning: '#f2b443',
        danger: '#ff7a6b',
      },
    },
    type: {
      head: { family: SYSTEM_SANS, weight: 600, tracking: -0.015 },
      body: { family: SYSTEM_SANS, weight: 400, tracking: 0 },
      mono: MONO,
      scale: [14, 17, 21, 32, 52],
      leading: { body: 1.6, head: 1.1 },
    },
    space: { grid: 8, section: 112, gap: 24 },
    radius: { control: 6, card: 12, pill: true },
    shadow: { float: '0 2px 5px rgb(50 50 93 / 0.1), 0 13px 27px -5px rgb(50 50 93 / 0.18)' },
    motion: { duration: 200, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)' },
    density: 'regular',
  },
};

const things: TasteSeed = {
  id: 'things',
  name: 'Things',
  summary:
    'Calm and airy: soft white space, gentle blue for actions, rounded corners and nothing that shouts.',
  traits: ['calm', 'airy', 'gentle', 'crafted'],
  inspiredBy: { name: 'Things by Cultured Code', url: 'https://culturedcode.com/things/' },
  tokens: {
    scheme: 'light',
    color: {
      light: {
        canvas: '#ffffff',
        surface: '#f7f8fa',
        ink: '#1d1d1f',
        muted: '#6b6e76',
        line: '#e8e9ed',
        accent: '#1f6fd6',
        onAccent: '#ffffff',
        accentSoft: '#e8f1fc',
        success: '#2b8a4a',
        warning: '#a8670a',
        danger: '#c73a3a',
      },
      dark: {
        canvas: '#1c1d20',
        surface: '#25272b',
        ink: '#f2f2f4',
        muted: '#a3a6ad',
        line: '#33353a',
        accent: '#4d94ff',
        onAccent: '#0b1a2e',
        accentSoft: '#1b2c45',
        success: '#5cc27f',
        warning: '#e6a23c',
        danger: '#ff6b6b',
      },
    },
    type: {
      head: { family: APPLE_SANS, weight: 600, tracking: -0.01 },
      body: { family: APPLE_SANS, weight: 400, tracking: 0 },
      mono: MONO,
      scale: [14, 17, 22, 30, 44],
      leading: { body: 1.6, head: 1.15 },
    },
    space: { grid: 8, section: 128, gap: 24 },
    radius: { control: 10, card: 16, pill: false },
    shadow: { float: '0 1px 2px rgb(0 0 0 / 0.04), 0 6px 20px rgb(0 0 0 / 0.06)' },
    motion: { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    density: 'airy',
  },
};

const arc: TasteSeed = {
  id: 'arc',
  name: 'Arc',
  summary:
    'Playful and warm: a soft tinted canvas, a bold coral-red accent, big friendly headlines and round shapes.',
  traits: ['playful', 'warm', 'bold', 'round'],
  inspiredBy: { name: 'Arc by The Browser Company', url: 'https://arc.net' },
  tokens: {
    scheme: 'light',
    color: {
      light: {
        canvas: '#fff7f2',
        surface: '#ffffff',
        ink: '#2a1a1f',
        muted: '#6d5a5f',
        line: '#f1e2da',
        accent: '#cc3348',
        onAccent: '#ffffff',
        accentSoft: '#fde6e3',
        success: '#2d8551',
        warning: '#9c6200',
        danger: '#c22f2f',
      },
      dark: {
        canvas: '#1e1418',
        surface: '#2a1d22',
        ink: '#fbeee9',
        muted: '#c4adb3',
        line: '#3b2a30',
        accent: '#ff6b7f',
        onAccent: '#2a1a1f',
        accentSoft: '#4a2230',
        success: '#5fcb8a',
        warning: '#f0b64d',
        danger: '#ff7a7a',
      },
    },
    type: {
      head: {
        family: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
        weight: 600,
        tracking: -0.02,
      },
      body: { family: SYSTEM_SANS, weight: 400, tracking: 0 },
      mono: MONO,
      scale: [14, 17, 22, 36, 64],
      leading: { body: 1.6, head: 1.04 },
    },
    space: { grid: 8, section: 112, gap: 20 },
    radius: { control: 14, card: 24, pill: true },
    shadow: { float: '0 2px 0 rgb(42 26 31 / 0.06), 0 12px 32px rgb(217 58 79 / 0.12)' },
    motion: { duration: 220, easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)' },
    density: 'regular',
  },
};

/** Write the one master prompt that makes an app follow a taste. Plain words, no hype. */
export function masterPrompt(
  t: Pick<Taste, 'name' | 'label' | 'summary' | 'traits' | 'tokens' | 'credit'>,
): string {
  const k = t.tokens;
  const p = k.color[k.scheme];
  const alt = k.color[k.scheme === 'light' ? 'dark' : 'light'];
  const lines = [
    `Restyle this app in a ${t.label.toLowerCase()} taste. ${t.summary}`,
    '',
    'Rules:',
    `- One primary action per screen, filled with the accent ${p.accent} and text ${p.onAccent}${k.radius.pill ? ' as a pill' : ''}. Everything else is secondary or plain.`,
    `- Colors (${k.scheme} scheme): canvas ${p.canvas}, surface ${p.surface}, text ${p.ink}, muted text ${p.muted}, borders ${p.line}, accent ${p.accent}, soft accent ${p.accentSoft}. Success ${p.success}, warning ${p.warning}, danger ${p.danger}.`,
    `- ${k.scheme === 'light' ? 'Dark' : 'Light'} scheme: canvas ${alt.canvas}, surface ${alt.surface}, text ${alt.ink}, muted ${alt.muted}, borders ${alt.line}, accent ${alt.accent}.`,
    `- Type: headlines ${k.type.head.family.split(',')[0]} at weight ${k.type.head.weight}, letter spacing ${k.type.head.tracking}em, line height ${k.type.leading.head}; body ${k.type.body.family.split(',')[0]} at ${k.type.body.weight}, line height ${k.type.leading.body}. Use only these sizes: ${k.type.scale.join(', ')}px.`,
    `- Spacing on a ${k.space.grid}px grid; ${k.space.gap}px between items, ${k.space.section}px between page sections on desktop. ${k.density === 'compact' ? 'Keep it dense and information-rich.' : k.density === 'airy' ? 'Leave generous white space; never crowd.' : 'Balanced density.'}`,
    `- Radius ${k.radius.control}px on controls and ${k.radius.card}px on cards. Shadow only on floating elements: ${k.shadow.float}.`,
    `- Motion: ${k.motion.duration}ms ${k.motion.easing}, one purposeful animation per moment, respect prefers-reduced-motion.`,
    '- Text contrast at least 4.5:1, touch targets at least 44px, visible focus rings in the accent color.',
    '- Keep the real content and copy. No hype words, no emoji icons, no decorative gradients, no logos you were not given.',
    '',
    `Feel: ${t.traits.join(', ')}.`,
    t.credit,
  ];
  return lines.join('\n');
}

function build(seed: TasteSeed, kind: Taste['kind'] = 'builtin'): Taste {
  const label = seed.label ?? `${seed.name}-inspired`;
  const credit = `Taste inspired by ${seed.inspiredBy.name} (${seed.inspiredBy.url}), not affiliated. Pressed on 1press.com.`;
  const base = { ...seed, kind, label, credit };
  return { ...base, masterPrompt: masterPrompt(base), vector: tasteVector(seed.tokens) };
}

export const BUILTIN_TASTES: Taste[] = [linear, stripe, things, arc].map((s) => build(s));

export const SURPRISE_ID = 'surprise';

export function getBuiltinTaste(id: string): Taste | undefined {
  return BUILTIN_TASTES.find((t) => t.id === id);
}

/** Shape of system_versions.tokens that systemToTaste understands (written by tools and Explorer). */
export interface SystemTokensLike {
  color?: Partial<Record<'light' | 'dark', Partial<TastePalette>>> & Partial<TastePalette>;
  type?: Partial<TasteTokens['type']>;
  space?: Partial<TasteTokens['space']>;
  radius?: Partial<TasteTokens['radius']>;
  shadow?: Partial<TasteTokens['shadow']>;
  motion?: Partial<TasteTokens['motion']>;
  density?: TasteTokens['density'];
  scheme?: TasteTokens['scheme'];
}

/**
 * Turn a published design system into a taste. Missing values fall back to the Stripe-inspired
 * taste so the reprint is always complete; flat color maps count as the light scheme.
 */
export function systemToTaste(sys: {
  slug: string;
  name: string;
  description?: string | null;
  creditName?: string | null;
  url?: string;
  tokens: SystemTokensLike;
}): Taste {
  const base = stripe.tokens;
  const t = sys.tokens ?? {};
  const flat: Partial<TastePalette> = {};
  for (const k of Object.keys(base.color.light) as (keyof TastePalette)[]) {
    const v = (t.color as Record<string, unknown> | undefined)?.[k];
    if (typeof v === 'string') flat[k] = v;
  }
  const light = { ...base.color.light, ...flat, ...(t.color?.light ?? {}) };
  const dark = { ...base.color.dark, ...(t.color?.dark ?? {}) };
  const tokens: TasteTokens = {
    scheme: t.scheme ?? 'light',
    color: {
      light: sanitizePalette(light, base.color.light),
      dark: sanitizePalette(dark, base.color.dark),
    },
    type: sanitizeType(t.type, base.type),
    space: { ...base.space, ...(t.space ?? {}) },
    radius: { ...base.radius, ...(t.radius ?? {}) },
    shadow: { ...base.shadow, ...(t.shadow ?? {}) },
    motion: { ...base.motion, ...(t.motion ?? {}) },
    density: t.density ?? 'regular',
  };
  const by = sys.creditName || sys.name;
  return build(
    {
      id: `system:${sys.slug}`,
      name: sys.name,
      label: sys.name,
      summary: sys.description?.trim() || `The ${sys.name} design system from the 1press library.`,
      traits: [tokens.scheme, tokens.density, tokens.radius.control >= 12 ? 'round' : 'sharp'],
      inspiredBy: { name: by, url: sys.url ?? `https://1press.com/s/${sys.slug}` },
      tokens,
    },
    'system',
  );
}

/**
 * System tokens come in more than one shape: tools write `scale` as px numbers, the studio and
 * community systems as named steps (`{ body: { size: 16, ... } }`). Anything unusable falls back.
 */
export function sanitizeType(raw: unknown, fallback: TasteTokens['type']): TasteTokens['type'] {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const sizes = (v: unknown): number[] => {
    const list = Array.isArray(v)
      ? v.map(num)
      : v && typeof v === 'object'
        ? Object.values(v).map(
            (x) =>
              num(x) ?? (x && typeof x === 'object' ? num((x as { size?: unknown }).size) : null),
          )
        : [];
    return [...new Set(list.filter((n): n is number => n !== null))].sort((a, b) => a - b);
  };
  const font = (v: unknown, fb: TasteFont): TasteFont => {
    const f = (v && typeof v === 'object' ? v : {}) as Partial<TasteFont>;
    return {
      family: typeof f.family === 'string' && f.family.trim() ? f.family : fb.family,
      weight: num(f.weight) ?? fb.weight,
      tracking:
        typeof f.tracking === 'number' && Number.isFinite(f.tracking) ? f.tracking : fb.tracking,
    };
  };
  const scale = sizes(t.scale);
  const leading = (t.leading && typeof t.leading === 'object' ? t.leading : {}) as Record<
    string,
    unknown
  >;
  return {
    head: font(t.head, fallback.head),
    body: font(t.body, fallback.body),
    mono: typeof t.mono === 'string' && t.mono.trim() ? t.mono : fallback.mono,
    scale: scale.length >= 3 ? scale.slice(0, 7) : fallback.scale,
    leading: {
      body: num(leading.body) ?? fallback.leading.body,
      head: num(leading.head) ?? fallback.leading.head,
    },
  };
}

function sanitizePalette(p: TastePalette, fallback: TastePalette): TastePalette {
  const out = { ...p };
  for (const k of Object.keys(out) as (keyof TastePalette)[]) {
    if (!parseColor(out[k])) out[k] = fallback[k];
  }
  return out;
}

export interface TasteIssue {
  taste: string;
  issue: string;
}

/** Completeness and quality check for a taste; empty means valid. Used by tests and by systemToTaste callers. */
export function validateTaste(t: Taste): TasteIssue[] {
  const issues: TasteIssue[] = [];
  const add = (issue: string) => issues.push({ taste: t.id, issue });
  if (!t.id || !t.name || !t.summary) add('missing id, name or summary');
  if (!t.credit.includes('inspired by') && !t.credit.includes('Taste inspired by'))
    add('credit must say inspired by');
  for (const scheme of ['light', 'dark'] as const) {
    const p = t.tokens.color[scheme];
    for (const [k, v] of Object.entries(p))
      if (!parseColor(v)) add(`${scheme}.${k} is not a color`);
    if (parseColor(p.ink) && parseColor(p.canvas) && contrastRatio(p.ink, p.canvas) < 4.5)
      add(`${scheme} ink on canvas under 4.5:1`);
    if (parseColor(p.muted) && parseColor(p.canvas) && contrastRatio(p.muted, p.canvas) < 4.5)
      add(`${scheme} muted on canvas under 4.5:1`);
    if (parseColor(p.onAccent) && parseColor(p.accent) && contrastRatio(p.onAccent, p.accent) < 4.5)
      add(`${scheme} onAccent on accent under 4.5:1`);
  }
  const s = t.tokens.type.scale;
  if (s.length < 4 || s.length > 7) add('type scale must have 4 to 7 steps');
  if (s.some((v, i) => i > 0 && v <= s[i - 1]!)) add('type scale must ascend');
  if (t.tokens.space.section % t.tokens.space.grid || t.tokens.space.gap % 4)
    add('spacing off the grid');
  if (!t.masterPrompt.includes(t.tokens.color[t.tokens.scheme].accent))
    add('master prompt missing accent');
  if (t.vector.length !== 6) add('style vector must have 6 dimensions');
  return issues;
}
