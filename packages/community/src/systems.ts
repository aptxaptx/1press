/**
 * Design system token schema (CLAUDE.md section 14): color roles and ramps for light and dark,
 * type, spacing, radius, shadow and motion tokens, plus components, usage rules and one master
 * prompt. The validator is hand-written so exports can trust every value they print.
 *
 * Storage mapping: system_versions.tokens = SystemTokens, .components = SystemComponent[],
 * .rules = string[], .prompt = master prompt.
 */

/** Color roles every system defines, in light and dark (section 30 names). */
export const REQUIRED_COLOR_ROLES = [
  'canvas',
  'surface',
  'ink',
  'muted',
  'line',
  'accent',
  'accent-soft',
  'success',
  'warning',
  'danger',
] as const;
export type ColorRole = (typeof REQUIRED_COLOR_ROLES)[number];

/** Font roles every system defines. */
export const REQUIRED_FONT_ROLES = ['heading', 'body'] as const;

export const EASING_KEYWORDS: Record<string, [number, number, number, number]> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};

export type ColorSet = Record<string, string>;
/** A ramp maps steps ("50" to "950") to hex colors. */
export type ColorRamp = Record<string, string>;

export interface FontToken {
  /** Font stack, first entry is the brand face, e.g. ["Fraunces", "Georgia", "serif"]. */
  stack: string[];
  weight: number;
}

export interface TypeStep {
  /** px */
  size: number;
  /** unitless multiplier */
  lineHeight: number;
  weight: number;
  /** a key of type.fonts; defaults to "body" */
  font?: string;
}

export interface SystemTokens {
  color: {
    light: ColorSet;
    dark: ColorSet;
    /** optional named ramps per mode, e.g. { light: { violet: { "50": "#..." } } } */
    ramps?: { light: Record<string, ColorRamp>; dark: Record<string, ColorRamp> };
  };
  type: {
    fonts: Record<string, FontToken>;
    scale: Record<string, TypeStep>;
  };
  spacing: {
    /** grid unit in px, 4 or 8 */
    base: number;
    /** px values */
    scale: Record<string, number>;
  };
  /** px values; use 9999 for pills */
  radius: Record<string, number>;
  /** CSS box-shadow values */
  shadow: Record<string, string>;
  motion: {
    /** ms */
    duration: Record<string, number>;
    /** keyword (ease-out) or cubic-bezier(a, b, c, d) */
    easing: Record<string, string>;
  };
}

export interface SystemComponent {
  name: string;
  description: string;
  variants?: string[];
}

export interface SystemCredit {
  /** the person or team who made this system */
  creator?: { name: string; handle?: string; url?: string };
  /** set when the system is a fork */
  forkedFrom?: { slug: string; name: string; creatorName?: string };
  /** Explorer systems are "in the spirit of" a real product */
  inspiredBy?: { name: string; url: string };
}

export interface DesignSystem {
  slug: string;
  name: string;
  description?: string;
  version: number;
  tokens: SystemTokens;
  components: SystemComponent[];
  rules: string[];
  prompt: string;
  credit: SystemCredit;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

// ---------------------------------------------------------------------------
// Primitive checks

export const TOKEN_NAME = /^[a-z0-9][a-z0-9-]*$/;
export const SLUG = /^[a-z0-9-]+$/;
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const CSS_COLOR_FN = /^(?:rgba?|hsla?)\(\s*[0-9.%\s,/-]+\)$/;
/**
 * Text fields land in code comments and markdown lists in exports, so they stay on one line and
 * never open or close a comment. CSS values are guarded by their own parsers below.
 */
const UNSAFE = /[\n\r]|\*\/|\/\*/;
const FONT_NAME = /^[A-Za-z0-9 _.-]+$/;

export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && HEX.test(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isPositiveNumber(v: unknown, allowZero = false): v is number {
  return typeof v === 'number' && Number.isFinite(v) && (allowZero ? v >= 0 : v > 0);
}

function safeText(v: unknown, max: number): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max && !UNSAFE.test(v);
}

// ---------------------------------------------------------------------------
// Shadows: parsed once, used by the validator and by structured exports.

export interface ShadowLayer {
  inset: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

function splitTopLevel(s: string, sep: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && sep.test(ch)) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const LENGTH = /^-?(?:\d+\.?\d*|\.\d+)(?:px)?$/;

/** Parse a CSS box-shadow value into layers; returns null when it is not a simple shadow. */
export function parseShadow(value: string): ShadowLayer[] | null {
  if (value.trim() === 'none') return [];
  const layers = splitTopLevel(value, /,/);
  if (layers.length === 0) return null;
  const out: ShadowLayer[] = [];
  for (const layer of layers) {
    const parts = splitTopLevel(layer, /\s/);
    let inset = false;
    let color: string | null = null;
    const lengths: number[] = [];
    for (const p of parts) {
      if (p === 'inset' && !inset) inset = true;
      else if (LENGTH.test(p)) lengths.push(parseFloat(p));
      else if (color === null && (HEX.test(p) || CSS_COLOR_FN.test(p))) color = p;
      else return null;
    }
    if (color === null || lengths.length < 2 || lengths.length > 4) return null;
    out.push({
      inset,
      x: lengths[0] ?? 0,
      y: lengths[1] ?? 0,
      blur: lengths[2] ?? 0,
      spread: lengths[3] ?? 0,
      color,
    });
  }
  return out;
}

/** Cubic bezier for an easing token; null when it is not a keyword or cubic-bezier(). */
export function parseEasing(value: string): [number, number, number, number] | null {
  const kw = EASING_KEYWORDS[value.trim()];
  if (kw) return kw;
  const m = /^cubic-bezier\(\s*([^)]*)\)$/.exec(value.trim());
  if (!m) return null;
  const nums = (m[1] ?? '').split(',').map((n) => Number(n.trim()));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) return null;
  const [a, b, c, d] = nums as [number, number, number, number];
  if (a < 0 || a > 1 || c < 0 || c > 1) return null;
  return [a, b, c, d];
}

// ---------------------------------------------------------------------------
// Validators

function checkNamedRecord(
  errors: string[],
  path: string,
  v: unknown,
  check: (val: unknown, p: string) => void,
  opts: { min?: number } = {},
): void {
  if (!isRecord(v)) {
    errors.push(`${path} must be an object`);
    return;
  }
  const keys = Object.keys(v);
  if (keys.length < (opts.min ?? 1)) errors.push(`${path} needs at least ${opts.min ?? 1} entry`);
  for (const k of keys) {
    if (!TOKEN_NAME.test(k)) errors.push(`${path}.${k}: names use lowercase letters, digits, -`);
    check(v[k], `${path}.${k}`);
  }
}

function checkColorSet(errors: string[], path: string, v: unknown): void {
  checkNamedRecord(errors, path, v, (c, p) => {
    if (!isHexColor(c)) errors.push(`${p} must be a hex color like #5b45e0`);
  });
  if (isRecord(v))
    for (const role of REQUIRED_COLOR_ROLES)
      if (!(role in v)) errors.push(`${path}.${role} is required`);
}

/** Validate a tokens object (system_versions.tokens). */
export function validateTokens(input: unknown, path = 'tokens'): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, errors: [`${path} must be an object`] };

  // color
  const color = input.color;
  if (!isRecord(color)) errors.push(`${path}.color must be an object`);
  else {
    checkColorSet(errors, `${path}.color.light`, color.light);
    checkColorSet(errors, `${path}.color.dark`, color.dark);
    if (color.ramps !== undefined) {
      if (!isRecord(color.ramps)) errors.push(`${path}.color.ramps must be an object`);
      else
        for (const mode of ['light', 'dark'] as const)
          checkNamedRecord(errors, `${path}.color.ramps.${mode}`, color.ramps[mode], (ramp, p) =>
            checkNamedRecord(errors, p, ramp, (c, pp) => {
              if (!isHexColor(c)) errors.push(`${pp} must be a hex color`);
            }),
          );
    }
  }

  // type
  const type = input.type;
  if (!isRecord(type)) errors.push(`${path}.type must be an object`);
  else {
    const fonts = type.fonts;
    checkNamedRecord(errors, `${path}.type.fonts`, fonts, (f, p) => {
      if (!isRecord(f)) return void errors.push(`${p} must be an object`);
      if (!Array.isArray(f.stack) || f.stack.length === 0)
        errors.push(`${p}.stack must list at least one font`);
      else
        f.stack.forEach((name, i) => {
          if (typeof name !== 'string' || !FONT_NAME.test(name))
            errors.push(`${p}.stack[${i}] must be a plain font name`);
        });
      if (!isWeight(f.weight)) errors.push(`${p}.weight must be 100 to 900 in steps of 100`);
    });
    if (isRecord(fonts))
      for (const role of REQUIRED_FONT_ROLES)
        if (!(role in fonts)) errors.push(`${path}.type.fonts.${role} is required`);
    checkNamedRecord(errors, `${path}.type.scale`, type.scale, (s, p) => {
      if (!isRecord(s)) return void errors.push(`${p} must be an object`);
      if (!isPositiveNumber(s.size) || s.size > 400) errors.push(`${p}.size must be px above 0`);
      if (!isPositiveNumber(s.lineHeight) || s.lineHeight > 4)
        errors.push(`${p}.lineHeight must be a multiplier between 0 and 4`);
      if (!isWeight(s.weight)) errors.push(`${p}.weight must be 100 to 900 in steps of 100`);
      if (
        s.font !== undefined &&
        (!isRecord(fonts) || typeof s.font !== 'string' || !(s.font in fonts))
      )
        errors.push(`${p}.font must name a font in type.fonts`);
    });
  }

  // spacing
  const spacing = input.spacing;
  if (!isRecord(spacing)) errors.push(`${path}.spacing must be an object`);
  else {
    if (spacing.base !== 4 && spacing.base !== 8)
      errors.push(`${path}.spacing.base must be 4 or 8`);
    checkNamedRecord(errors, `${path}.spacing.scale`, spacing.scale, (n, p) => {
      if (!isPositiveNumber(n, true)) errors.push(`${p} must be px at or above 0`);
    });
  }

  checkNamedRecord(errors, `${path}.radius`, input.radius, (n, p) => {
    if (!isPositiveNumber(n, true)) errors.push(`${p} must be px at or above 0`);
  });

  checkNamedRecord(
    errors,
    `${path}.shadow`,
    input.shadow,
    (s, p) => {
      if (typeof s !== 'string' || parseShadow(s) === null)
        errors.push(`${p} must be a CSS box-shadow like "0 1px 2px rgba(0, 0, 0, 0.08)"`);
    },
    { min: 0 },
  );

  const motion = input.motion;
  if (!isRecord(motion)) errors.push(`${path}.motion must be an object`);
  else {
    checkNamedRecord(errors, `${path}.motion.duration`, motion.duration, (n, p) => {
      if (!isPositiveNumber(n, true) || n > 10000) errors.push(`${p} must be ms from 0 to 10000`);
    });
    checkNamedRecord(errors, `${path}.motion.easing`, motion.easing, (e, p) => {
      if (typeof e !== 'string' || parseEasing(e) === null)
        errors.push(`${p} must be a keyword like ease-out or cubic-bezier(a, b, c, d)`);
    });
  }

  return { ok: errors.length === 0, errors };
}

function isWeight(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 100 && v <= 900 && v % 100 === 0;
}

/** Validate components (system_versions.components). */
export function validateComponents(input: unknown, path = 'components'): ValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(input)) return { ok: false, errors: [`${path} must be a list`] };
  const seen = new Set<string>();
  input.forEach((c, i) => {
    const p = `${path}[${i}]`;
    if (!isRecord(c)) return void errors.push(`${p} must be an object`);
    if (!safeText(c.name, 60)) errors.push(`${p}.name must be plain text up to 60 characters`);
    else if (seen.has(c.name.toLowerCase())) errors.push(`${p}.name "${c.name}" is listed twice`);
    else seen.add(c.name.toLowerCase());
    if (!safeText(c.description, 500))
      errors.push(`${p}.description must be plain text up to 500 characters`);
    if (c.variants !== undefined) {
      if (!Array.isArray(c.variants)) errors.push(`${p}.variants must be a list`);
      else
        c.variants.forEach((v, j) => {
          if (!safeText(v, 40)) errors.push(`${p}.variants[${j}] must be plain text`);
        });
    }
  });
  return { ok: errors.length === 0, errors };
}

/** Validate usage rules (system_versions.rules). */
export function validateRules(input: unknown, path = 'rules'): ValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(input)) return { ok: false, errors: [`${path} must be a list`] };
  input.forEach((r, i) => {
    if (!safeText(r, 300))
      errors.push(`${path}[${i}] must be one line of plain text up to 300 characters`);
  });
  return { ok: errors.length === 0, errors };
}

function checkCredit(errors: string[], v: unknown): void {
  if (!isRecord(v)) return void errors.push('credit must be an object');
  const url = (u: unknown) => typeof u === 'string' && /^https?:\/\/[^\s<>"'`]+$/.test(u);
  if (v.creator !== undefined) {
    const c = v.creator;
    if (!isRecord(c) || !safeText(c.name, 80)) errors.push('credit.creator.name is required');
    else {
      if (
        c.handle !== undefined &&
        (typeof c.handle !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(c.handle))
      )
        errors.push('credit.creator.handle must be letters, digits, _ or -');
      if (c.url !== undefined && !url(c.url))
        errors.push('credit.creator.url must be an http(s) link');
    }
  }
  if (v.forkedFrom !== undefined) {
    const f = v.forkedFrom;
    if (!isRecord(f) || typeof f.slug !== 'string' || !SLUG.test(f.slug) || !safeText(f.name, 80))
      errors.push('credit.forkedFrom needs a slug and a name');
    else if (f.creatorName !== undefined && !safeText(f.creatorName, 80))
      errors.push('credit.forkedFrom.creatorName must be plain text');
  }
  if (v.inspiredBy !== undefined) {
    const s = v.inspiredBy;
    if (!isRecord(s) || !safeText(s.name, 80) || !url(s.url))
      errors.push('credit.inspiredBy needs a name and an http(s) link');
  }
}

/** Validate a whole design system version, ready for export. */
export function validateSystem(input: unknown): ValidationResult {
  if (!isRecord(input)) return { ok: false, errors: ['system must be an object'] };
  const errors: string[] = [];
  if (typeof input.slug !== 'string' || !SLUG.test(input.slug) || input.slug.length > 80)
    errors.push('slug must use lowercase letters, digits and -');
  if (!safeText(input.name, 80)) errors.push('name must be plain text up to 80 characters');
  if (input.description !== undefined && !safeText(input.description, 300))
    errors.push('description must be one line of plain text up to 300 characters');
  if (typeof input.version !== 'number' || !Number.isInteger(input.version) || input.version < 1)
    errors.push('version must be a whole number from 1');
  errors.push(...validateTokens(input.tokens).errors);
  errors.push(...validateComponents(input.components).errors);
  errors.push(...validateRules(input.rules).errors);
  if (typeof input.prompt !== 'string' || input.prompt.trim().length === 0)
    errors.push('prompt is required');
  else if (input.prompt.length > 20000) errors.push('prompt must be at most 20000 characters');
  checkCredit(errors, input.credit);
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Sample system: the 1press system from section 30. Valid by construction (tested).

export function sampleTokens(): SystemTokens {
  return {
    color: {
      light: {
        canvas: '#ffffff',
        surface: '#ffffff',
        ink: '#1d1d1f',
        muted: '#6e6e73',
        line: '#d2d2d7',
        accent: '#0071e3',
        'accent-soft': '#e8f2ff',
        success: '#1a7f4e',
        warning: '#a8650a',
        danger: '#c4332b',
      },
      dark: {
        canvas: '#000000',
        surface: '#1d1d1f',
        ink: '#f5f5f7',
        muted: '#a1a1a6',
        line: '#424245',
        accent: '#2997ff',
        'accent-soft': '#1a2a3a',
        success: '#3fc28a',
        warning: '#e0a84a',
        danger: '#ef6b62',
      },
    },
    type: {
      fonts: {
        heading: {
          stack: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Display', 'system-ui', 'sans-serif'],
          weight: 600,
        },
        body: {
          stack: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'system-ui', 'sans-serif'],
          weight: 400,
        },
        mono: { stack: ['JetBrains Mono', 'ui-monospace', 'monospace'], weight: 400 },
      },
      scale: {
        small: { size: 14, lineHeight: 1.6, weight: 400 },
        body: { size: 16, lineHeight: 1.6, weight: 400 },
        lead: { size: 20, lineHeight: 1.6, weight: 400 },
        title: { size: 28, lineHeight: 1.1, weight: 500, font: 'heading' },
        headline: { size: 40, lineHeight: 1.1, weight: 500, font: 'heading' },
        display: { size: 56, lineHeight: 1.1, weight: 500, font: 'heading' },
      },
    },
    spacing: {
      base: 4,
      scale: { '1': 4, '2': 8, '3': 12, '4': 16, '6': 24, '8': 32, '12': 48, '16': 64 },
    },
    radius: { control: 10, card: 18, pill: 9999 },
    shadow: {
      float: '0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 24px rgba(0, 0, 0, 0.08)',
    },
    motion: {
      duration: { fast: 150, base: 200, slow: 250 },
      easing: { out: 'ease-out' },
    },
  };
}

export function sampleSystem(overrides: Partial<DesignSystem> = {}): DesignSystem {
  return {
    slug: '1press',
    name: '1press',
    description: 'White canvas, system type, one blue accent. Apple-style minimalism.',
    version: 1,
    tokens: sampleTokens(),
    components: [
      {
        name: 'Button',
        description: 'Pill for the one primary action; quiet outline for the rest.',
        variants: ['primary', 'secondary', 'ghost'],
      },
      { name: 'Input', description: '44px tall field with a visible accent focus ring.' },
      { name: 'Card', description: 'White surface, 16px radius, no shadow unless it floats.' },
      {
        name: 'Nav',
        description: 'Top bar with links on the left and one accent pill on the right.',
      },
      {
        name: 'Modal',
        description: 'Centered dialog with a soft float shadow and one primary action.',
      },
      {
        name: 'Table',
        description: 'Hairline rows on surface, muted headers, numbers aligned right.',
      },
      { name: 'Toast', description: 'Bottom corner message that leaves after a few seconds.' },
      { name: 'Tabs', description: 'Text tabs with an accent underline on the selected one.' },
    ],
    rules: [
      'One primary action per screen.',
      'Use about 4 type sizes and 2 weights.',
      'Keep every spacing value on the 4px grid.',
      'Text pairs reach 4.5:1 contrast; targets are at least 44px.',
      'No decorative gradients or emoji icons.',
    ],
    prompt:
      'Build this screen with the 1press design system. White canvas (#ffffff), sunk bands #f5f5f7, ink #1d1d1f. System SF stack for headlines and body at weight 600/400. One blue accent (#0071e3) for the primary action; links #0066cc. Keep spacing on a 4px grid, 10px radius on controls and 18px on cards.',
    credit: { creator: { name: '1press', handle: '1press', url: 'https://1press.com' } },
    ...overrides,
  };
}
