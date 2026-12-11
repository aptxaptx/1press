/**
 * Pasted-code parser for the taste checker (CLAUDE.md section 13). Works on source text without
 * rendering: CSS, HTML, JSX/TSX (Vue and Svelte are treated as HTML plus CSS). Extracts the facts
 * the code rules need. Never throws; input is capped at 200 KB.
 */
import {
  composite,
  contrastRatio,
  extractColors,
  hslToRgb,
  parseColor,
  rgbToHsl,
  chroma,
  hue,
  toHex,
} from '@1press/taste/color';
import type { RGBA } from '@1press/taste/color';

export const MAX_INPUT = 200_000;

export type CodeKind = 'css' | 'html' | 'jsx' | 'text';

export interface ColorUse {
  color: RGBA;
  /** Where it came from: a CSS property, custom property name or Tailwind class. */
  source: string;
  /** True for semantic status colors (success, warning, danger, error, info). */
  semantic: boolean;
}

export interface ShadowUse {
  value: string;
  blur: number;
  /** A clearly colored (non-neutral, visible) shadow: a glow. */
  colored: boolean;
}

export interface ColorPair {
  fg: RGBA;
  bg: RGBA;
  /** Text size in px for the large-text threshold. */
  size: number;
  weight: number;
  where: string;
  /** False when the background was inferred from the page rather than declared together. */
  explicit: boolean;
}

export interface AiSignals {
  defaultFontOnly: boolean;
  purpleGradient: boolean;
  gradientText: boolean;
  roundedShadowCards: number;
  centeredHero: boolean;
  signals: string[];
}

export interface StateFacts {
  buttons: number;
  inputs: number;
  forms: number;
  lists: number;
  hover: number;
  focus: number;
  disabled: number;
  errorState: boolean;
  emptyState: boolean;
}

export interface CodeFacts {
  kind: CodeKind;
  truncated: boolean;
  length: number;
  fontSizes: number[];
  fontWeights: number[];
  /** Primary families (first in each stack), lowercase, excluding mono. "default-sans" for Tailwind font-sans and generic stacks. */
  fontFamilies: string[];
  monoFamilies: string[];
  colors: ColorUse[];
  gradients: { value: string; colors: RGBA[] }[];
  radii: number[];
  shadows: ShadowUse[];
  spacing: number[];
  emoji: string[];
  texts: string[];
  headings: string[];
  buttons: string[];
  focus: { removed: boolean; replaced: boolean; evidence: string[] };
  smallTargets: string[];
  images: number;
  imagesWithoutAlt: number;
  eyebrows: string[];
  effects: string[];
  colorPairs: ColorPair[];
  ai: AiSignals;
  states: StateFacts;
}

export function emptyFacts(kind: CodeKind = 'text', length = 0, truncated = false): CodeFacts {
  return {
    kind,
    truncated,
    length,
    fontSizes: [],
    fontWeights: [],
    fontFamilies: [],
    monoFamilies: [],
    colors: [],
    gradients: [],
    radii: [],
    shadows: [],
    spacing: [],
    emoji: [],
    texts: [],
    headings: [],
    buttons: [],
    focus: { removed: false, replaced: false, evidence: [] },
    smallTargets: [],
    images: 0,
    imagesWithoutAlt: 0,
    eyebrows: [],
    effects: [],
    colorPairs: [],
    ai: {
      defaultFontOnly: false,
      purpleGradient: false,
      gradientText: false,
      roundedShadowCards: 0,
      centeredHero: false,
      signals: [],
    },
    states: {
      buttons: 0,
      inputs: 0,
      forms: 0,
      lists: 0,
      hover: 0,
      focus: 0,
      disabled: 0,
      errorState: false,
      emptyState: false,
    },
  };
}

/* ------------------------------------------------------------------------------------------ */
/* Small helpers                                                                              */
/* ------------------------------------------------------------------------------------------ */

const EMOJI_RE = /\p{Extended_Pictographic}/gu;
/** Extended_Pictographic code points that are ordinary typography, not emoji icons. */
const NOT_EMOJI = new Set([
  0xa9, 0xae, 0x203c, 0x2049, 0x2122, 0x2139, 0x2194, 0x2195, 0x2196, 0x2197, 0x2198, 0x2199,
  0x21a9, 0x21aa,
]);

/** Emoji characters in a string, skipping (c), (r), (tm) and plain arrows. */
export function findEmoji(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(EMOJI_RE)) {
    const cp = m[0].codePointAt(0) ?? 0;
    if (!NOT_EMOJI.has(cp)) out.push(m[0]);
  }
  return out;
}

/** Parse one CSS length token to px. Returns null for anything else. */
export function parseLength(token: string): number | null {
  const m = /^(-?\d*\.?\d+)(px|rem|em|pt)?$/i.exec(token.trim());
  if (!m) return null;
  const n = parseFloat(m[1] ?? '');
  if (!Number.isFinite(n)) return null;
  const unit = (m[2] ?? '').toLowerCase();
  if (unit === 'rem' || unit === 'em') return n * 16;
  if (unit === 'pt') return (n * 4) / 3;
  if (unit === '' && n !== 0) return null;
  return n;
}

/** Split on commas that are not inside parentheses. */
function splitTopLevel(value: string, sep = ','): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === sep && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Font size from a CSS value: lengths, clamp() takes the middle value, min()/max() the first. */
export function parseFontSize(value: string): number | null {
  const v = value.trim().toLowerCase();
  const direct = parseLength(v);
  if (direct !== null) return direct;
  const fn = /^(clamp|min|max)\((.*)\)$/.exec(v);
  if (fn) {
    const args = splitTopLevel(fn[2] ?? '');
    if (fn[1] === 'clamp') {
      const mid = parseLength(args[1] ?? '');
      if (mid !== null) return mid;
      const lo = parseLength(args[0] ?? '');
      const hi = parseLength(args[2] ?? '');
      if (lo !== null && hi !== null) return (lo + hi) / 2;
      return lo ?? hi;
    }
    for (const a of args) {
      const n = parseLength(a);
      if (n !== null) return n;
    }
  }
  return null;
}

function parseWeight(value: string): number | null {
  const v = value.trim().toLowerCase();
  if (v === 'normal') return 400;
  if (v === 'bold') return 700;
  const n = Number(v);
  if (Number.isFinite(n) && n >= 1 && n <= 1000) return n;
  return null;
}

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  '-apple-system',
  'blinkmacsystemfont',
  'cursive',
  'fantasy',
]);
const SKIP_FAMILIES = new Set(['inherit', 'initial', 'unset', 'revert', 'var', '']);
/** Families that read as the default "nobody chose a typeface" look. */
export const DEFAULT_FAMILIES = new Set([
  'default-sans',
  'inter',
  'system-ui',
  'arial',
  'helvetica',
  'helvetica neue',
  'roboto',
  'segoe ui',
  'sans-serif',
]);

function isMono(name: string): boolean {
  return /mono|code|courier|consolas|menlo|monaco/.test(name);
}

function primaryFamily(value: string): string | null {
  const first = splitTopLevel(value)[0] ?? '';
  let name = first
    .replace(/^['"]|['"]$/g, '')
    .trim()
    .toLowerCase();
  if (name.startsWith('var(')) return null;
  if (SKIP_FAMILIES.has(name)) return null;
  if (GENERIC_FAMILIES.has(name))
    name = name === 'serif' || name === 'ui-serif' ? 'default-serif' : 'default-sans';
  if (name === 'monospace' || name === 'ui-monospace') name = 'default-mono';
  return name;
}

const SEMANTIC_RE = /success|warn|danger|error|info|destructive|positive|negative|critical/;

function toRgba(c: Omit<RGBA, 'a'>, a = 1): RGBA {
  return { r: c.r, g: c.g, b: c.b, a };
}

/* ------------------------------------------------------------------------------------------ */
/* Tailwind tables                                                                            */
/* ------------------------------------------------------------------------------------------ */

/** Tailwind v3 palettes at step 500. Other steps are approximated by lightness. */
export const TAILWIND_500: Record<string, string> = {
  slate: '#64748b',
  gray: '#6b7280',
  zinc: '#71717a',
  neutral: '#737373',
  stone: '#78716c',
  red: '#ef4444',
  orange: '#f97316',
  amber: '#f59e0b',
  yellow: '#eab308',
  lime: '#84cc16',
  green: '#22c55e',
  emerald: '#10b981',
  teal: '#14b8a6',
  cyan: '#06b6d4',
  sky: '#0ea5e9',
  blue: '#3b82f6',
  indigo: '#6366f1',
  violet: '#8b5cf6',
  purple: '#a855f7',
  fuchsia: '#d946ef',
  pink: '#ec4899',
  rose: '#f43f5e',
};
const NEUTRAL_PALETTES = new Set(['slate', 'gray', 'zinc', 'neutral', 'stone']);
const NEUTRAL_L: Record<string, number> = {
  '50': 0.98,
  '100': 0.96,
  '200': 0.91,
  '300': 0.84,
  '400': 0.65,
  '600': 0.31,
  '700': 0.24,
  '800': 0.15,
  '900': 0.09,
  '950': 0.04,
};
const CHROMA_L: Record<string, number> = {
  '50': 0.97,
  '100': 0.93,
  '200': 0.86,
  '300': 0.77,
  '400': 0.67,
  '600': 0.5,
  '700': 0.42,
  '800': 0.35,
  '900': 0.29,
  '950': 0.18,
};

/** Approximate a Tailwind palette color such as ("blue", "600"). */
export function tailwindColor(palette: string, shade: string): RGBA | null {
  const base = TAILWIND_500[palette];
  if (!base) return null;
  const c = parseColor(base);
  if (!c) return null;
  if (shade === '500') return c;
  const table = NEUTRAL_PALETTES.has(palette) ? NEUTRAL_L : CHROMA_L;
  const l = table[shade];
  if (l === undefined) return null;
  const hsl = rgbToHsl(c);
  return toRgba(hslToRgb({ ...hsl, l }));
}

const TW_TEXT_SIZES: Record<string, number> = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
  '5xl': 48,
  '6xl': 60,
  '7xl': 72,
  '8xl': 96,
  '9xl': 128,
};
const TW_WEIGHTS: Record<string, number> = {
  thin: 100,
  extralight: 200,
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};
const TW_RADII: Record<string, number> = {
  none: 0,
  sm: 2,
  '': 4,
  md: 6,
  lg: 8,
  xl: 12,
  '2xl': 16,
  '3xl': 24,
  full: 9999,
};
const TW_SHADOW_BLUR: Record<string, number> = {
  sm: 2,
  '': 3,
  md: 6,
  lg: 15,
  xl: 25,
  '2xl': 50,
  inner: 4,
};

/** A Tailwind color token like "blue-500", "white", "[#333]" with optional "/50" opacity. */
function twColorToken(token: string): RGBA | null {
  const [name = '', op] = token.split('/');
  let alpha = 1;
  if (op !== undefined) {
    const n = op.startsWith('[') ? parseFloat(op.slice(1)) : parseFloat(op) / 100;
    if (Number.isFinite(n)) alpha = Math.max(0, Math.min(1, n));
  }
  let c: RGBA | null = null;
  if (name === 'white') c = { r: 255, g: 255, b: 255, a: 1 };
  else if (name === 'black') c = { r: 0, g: 0, b: 0, a: 1 };
  else if (name.startsWith('[') && name.endsWith(']'))
    c = parseColor(name.slice(1, -1).replace(/_/g, ' '));
  else {
    const m = /^([a-z]+)-(\d{2,3})$/.exec(name);
    if (m) c = tailwindColor(m[1] ?? '', m[2] ?? '');
  }
  if (!c) return null;
  return { ...c, a: c.a * alpha };
}

/* ------------------------------------------------------------------------------------------ */
/* CSS                                                                                        */
/* ------------------------------------------------------------------------------------------ */

interface Decl {
  prop: string;
  value: string;
}
interface CssRule {
  selector: string;
  decls: Decl[];
}

function parseDecls(body: string): Decl[] {
  const out: Decl[] = [];
  for (const part of body.split(';')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const prop = part.slice(0, i).trim().toLowerCase();
    const value = part
      .slice(i + 1)
      .replace(/!important/i, '')
      .trim();
    if (!/^-{0,2}[a-z][a-z0-9-]*$/.test(prop) || value === '') continue;
    out.push({ prop, value });
  }
  return out;
}

function parseCssRules(css: string): CssRule[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const out: CssRule[] = [];
  for (const m of clean.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const selector = (m[1] ?? '').trim().toLowerCase();
    if (selector.startsWith('@')) continue;
    out.push({ selector, decls: parseDecls(m[2] ?? '') });
  }
  return out;
}

/** JSX style objects: style={{ fontSize: 14, color: '#999' }} to CSS declarations. */
function parseStyleObject(src: string): Decl[] {
  const out: Decl[] = [];
  for (const m of src.matchAll(/([A-Za-z][\w]*)\s*:\s*('[^']*'|"[^"]*"|-?\d*\.?\d+)/g)) {
    const key = (m[1] ?? '').replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    let value = m[2] ?? '';
    if (/^['"]/.test(value)) value = value.slice(1, -1);
    else if (/size|padding|margin|gap|radius|height|width|spacing/.test(key) && value !== '0')
      value = `${value}px`;
    out.push({ prop: key, value });
  }
  return out;
}

/* ------------------------------------------------------------------------------------------ */
/* Collector                                                                                  */
/* ------------------------------------------------------------------------------------------ */

interface ElStyle {
  size?: number;
  weight?: number;
  fg?: RGBA;
  bg?: RGBA;
  bgGradient?: RGBA[];
  centered?: boolean;
}

class Collector {
  facts: CodeFacts;
  vars: Record<string, string> = {};
  pageBg: RGBA | null = null;
  declaredBgs: RGBA[] = [];
  /** Rules with a text color but no background, checked against the page later. */
  loosePairs: { fg: RGBA; size: number; weight: number; where: string }[] = [];
  focusReplacement = false;
  cssCards = 0;

  constructor(kind: CodeKind, length: number, truncated: boolean) {
    this.facts = emptyFacts(kind, length, truncated);
  }

  resolve(value: string, depth = 0): string {
    if (depth > 5 || !value.includes('var(')) return value;
    const next = value.replace(
      /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g,
      (_m, name: string, fb?: string) => {
        return this.vars[name] ?? fb ?? '';
      },
    );
    return this.resolve(next, depth + 1);
  }

  addColor(c: RGBA, source: string): void {
    if (c.a <= 0.05) return;
    this.facts.colors.push({ color: c, source, semantic: SEMANTIC_RE.test(source) });
  }

  addText(t: string): void {
    const s = t.replace(/\s+/g, ' ').trim();
    if (!s || s.length > 500) return;
    if (!/[\p{L}\p{Extended_Pictographic}]/u.test(s)) return;
    this.facts.texts.push(s);
  }

  addGradient(value: string, colors: RGBA[]): void {
    this.facts.gradients.push({ value: value.slice(0, 120), colors });
    if (colors.some((c) => chroma(c) > 0.25 && hue(c) >= 230 && hue(c) <= 320))
      this.facts.ai.purpleGradient = true;
  }

  addShadow(value: string, where: string): void {
    const v = value.trim().toLowerCase();
    if (v === 'none' || v === '') return;
    for (const part of splitTopLevel(v)) {
      const colors = extractColors(part);
      const lengths = part
        .replace(/(rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8}/g, ' ')
        .split(/\s+/)
        .map((t) => parseLength(t))
        .filter((n): n is number => n !== null);
      const blur = Math.abs(lengths[2] ?? 0);
      const colored = colors.some((c) => chroma(c) > 0.25 && c.a >= 0.2);
      this.facts.shadows.push({ value: part.slice(0, 80), blur, colored });
      if (colored && blur >= 20) this.facts.effects.push(`glow shadow on ${where}`);
    }
  }

  /** Apply one declaration's facts. Returns the resolved value. */
  decl(prop: string, raw: string, where: string): string {
    const value = this.resolve(raw);
    const lower = value.toLowerCase();
    if (prop.startsWith('--')) {
      for (const c of extractColors(lower)) this.addColor(c, prop);
      const named = parseColor(lower);
      if (named && !lower.startsWith('#') && !/^(rgb|hsl)/.test(lower)) this.addColor(named, prop);
      return value;
    }
    switch (prop) {
      case 'font-size': {
        const n = parseFontSize(lower);
        if (n !== null && n > 0) this.facts.fontSizes.push(round1(n));
        break;
      }
      case 'font-weight': {
        const n = parseWeight(lower);
        if (n !== null) this.facts.fontWeights.push(n);
        break;
      }
      case 'font-family':
        this.family(lower);
        break;
      case 'font': {
        const sizeTok = /(?:^|\s)(\d*\.?\d+(?:px|rem|em|pt))(?:\/\S+)?\s+(.+)$/.exec(lower);
        if (sizeTok) {
          const n = parseLength(sizeTok[1] ?? '');
          if (n !== null) this.facts.fontSizes.push(round1(n));
          this.family(sizeTok[2] ?? '');
        }
        const w = /(?:^|\s)(bold|[1-9]00)(?:\s)/.exec(lower);
        if (w) {
          const n = parseWeight(w[1] ?? '');
          if (n !== null) this.facts.fontWeights.push(n);
        }
        break;
      }
      case 'border-radius':
      case 'border-top-left-radius':
      case 'border-top-right-radius':
      case 'border-bottom-left-radius':
      case 'border-bottom-right-radius':
        for (const tok of lower.split(/[\s/]+/)) {
          if (tok.endsWith('%')) {
            if (parseFloat(tok) >= 50) this.facts.radii.push(9999);
            continue;
          }
          const n = parseLength(tok);
          if (n !== null) this.facts.radii.push(n >= 100 ? 9999 : round1(n));
        }
        break;
      case 'box-shadow':
        this.addShadow(lower, where);
        break;
      case 'text-shadow':
        if (lower !== 'none') this.facts.effects.push(`text-shadow on ${where}`);
        break;
      case 'filter':
      case 'backdrop-filter':
      case '-webkit-backdrop-filter':
        if (/blur\(/.test(lower))
          this.facts.effects.push(`${prop}: ${lower.slice(0, 40)} on ${where}`);
        break;
      case 'animation':
      case 'animation-name':
        if (/pulse|bounce|glow|shimmer|float|wiggle|ping/.test(lower))
          this.facts.effects.push(`animation ${lower.slice(0, 40)} on ${where}`);
        break;
      case 'background-clip':
      case '-webkit-background-clip':
        if (lower === 'text') this.facts.ai.gradientText = true;
        break;
      default:
        break;
    }
    if (
      /^(margin|padding)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$|^(row-|column-|grid-)?gap$/.test(
        prop,
      )
    ) {
      for (const tok of lower.split(/\s+/)) {
        const n = parseLength(tok);
        if (n !== null && n !== 0) this.facts.spacing.push(round1(Math.abs(n)));
      }
    }
    if (/gradient\(/.test(lower)) this.addGradient(lower, extractColors(lower));
    if (
      /^(color|background|background-color|background-image|border|border-[a-z-]*color|border(-top|-right|-bottom|-left)?|outline|outline-color|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration-color)$/.test(
        prop,
      )
    ) {
      // Keep the variable name and selector in the source so status colors stay semantic.
      const source = `${prop}: ${raw.trim().slice(0, 40)} (${where})`;
      for (const c of extractColors(lower)) this.addColor(c, source);
      for (const tok of lower.split(/[\s,]+/)) {
        if (/^[a-z]+$/.test(tok)) {
          const c = parseColor(tok);
          if (c && tok !== 'transparent') this.addColor(c, source);
        }
      }
    }
    return value;
  }

  family(value: string): void {
    const f = primaryFamily(value);
    if (!f) return;
    if (isMono(f)) this.facts.monoFamilies.push(f);
    else this.facts.fontFamilies.push(f);
  }

  /** A whole CSS rule: facts from each declaration plus selector-level checks. */
  rule(rule: CssRule): void {
    const sel = rule.selector;
    const where = sel.slice(0, 60) || 'rule';
    const map: Record<string, string> = {};
    for (const d of rule.decls) map[d.prop] = this.decl(d.prop, d.value, where);

    // States from selectors.
    if (/:hover/.test(sel)) this.facts.states.hover++;
    if (/:focus/.test(sel)) this.facts.states.focus++;
    if (/:disabled|\[disabled\]|aria-disabled/.test(sel)) this.facts.states.disabled++;
    if (/:invalid|error|invalid|aria-invalid/.test(sel)) this.facts.states.errorState = true;
    if (/empty/.test(sel)) this.facts.states.emptyState = true;
    const plain = !/:(hover|focus|active|disabled|visited)/.test(sel);
    if (plain && /(^|[\s,>+~])button\b|\.btn\b|\.button\b|\[role=.?button/.test(sel))
      this.facts.states.buttons++;
    if (plain && /(^|[\s,>+~])(input|select|textarea)\b|\.input\b/.test(sel))
      this.facts.states.inputs++;

    // Focus outline removed, and replacements.
    const outline = (map['outline'] ?? '').trim().toLowerCase();
    const removes =
      outline === 'none' ||
      outline === '0' ||
      outline === '0px' ||
      (map['outline-style'] ?? '') === 'none';
    if (/:focus/.test(sel)) {
      const replaces =
        (map['box-shadow'] !== undefined && map['box-shadow'] !== 'none') ||
        map['border'] !== undefined ||
        map['border-color'] !== undefined ||
        map['background'] !== undefined ||
        map['background-color'] !== undefined ||
        map['text-decoration'] !== undefined ||
        (map['outline'] !== undefined && !removes);
      if (replaces) this.focusReplacement = true;
    }
    if (removes) {
      this.facts.focus.removed = true;
      this.facts.focus.evidence.push(`${where} { outline: ${outline || 'none'} }`);
    }

    // Eyebrow labels: small uppercase text with letter spacing.
    const size = map['font-size'] !== undefined ? parseFontSize(map['font-size']) : null;
    const ls = (map['letter-spacing'] ?? '').trim();
    if (
      (map['text-transform'] ?? '').trim() === 'uppercase' &&
      ls &&
      ls !== 'normal' &&
      ls !== '0' &&
      (size === null || size <= 14)
    ) {
      this.facts.eyebrows.push(where);
    }

    // Touch targets.
    if (
      /(^|[\s,>+~])(button|a|input|select)\b|\.btn\b|\.button\b|icon-?button|\[role=.?button/.test(
        sel,
      )
    ) {
      const h = map['height'] !== undefined ? parseLength(map['height']) : null;
      const minH = map['min-height'] !== undefined ? parseLength(map['min-height']) : null;
      const eff = Math.max(h ?? 0, minH ?? 0);
      if ((h !== null || minH !== null) && eff > 0 && eff < 44)
        this.facts.smallTargets.push(`${where} (${round1(eff)}px tall)`);
    }

    // Cards: radius >= 12 with a shadow.
    const radius =
      map['border-radius'] !== undefined
        ? parseLength(map['border-radius'].split(/\s+/)[0] ?? '')
        : null;
    if (
      radius !== null &&
      radius >= 12 &&
      radius < 100 &&
      map['box-shadow'] &&
      map['box-shadow'] !== 'none'
    )
      this.cssCards++;

    // Color pairs.
    const fgRaw = map['color'];
    const bgRaw = map['background-color'] ?? map['background'];
    const fg = fgRaw !== undefined ? parseColor(fgRaw.trim()) : null;
    let bg: RGBA | null = null;
    if (bgRaw !== undefined) {
      bg = parseColor(bgRaw.trim()) ?? extractColors(bgRaw)[0] ?? null;
      if (bg && bg.a < 1 && !/gradient/.test(bgRaw))
        bg = composite(bg, this.pageBg ?? { r: 255, g: 255, b: 255, a: 1 });
    }
    if (bg && bg.a >= 0.99) {
      this.declaredBgs.push(bg);
      if (/^(html|body|:root)$|(^|,)\s*(html|body|:root)\s*(,|$)/.test(sel)) this.pageBg = bg;
    }
    const weight =
      map['font-weight'] !== undefined ? (parseWeight(map['font-weight']) ?? 400) : 400;
    if (fg && fg.a > 0.05) {
      if (bg && bg.a >= 0.99)
        this.facts.colorPairs.push({ fg, bg, size: size ?? 16, weight, where, explicit: true });
      else if (!bg) this.loosePairs.push({ fg, size: size ?? 16, weight, where });
    }
  }

  /* -------------------------------------------------------------------------------------- */

  /** Tailwind classes of one element. Returns the style that matters for pairs and checks. */
  classes(
    classes: string[],
    tag: string,
    where: string,
  ): ElStyle & { flags: Set<string>; height?: number } {
    const st: ElStyle & { flags: Set<string>; height?: number } = { flags: new Set() };
    const gradientStops: RGBA[] = [];
    let hasGradient = false;
    let radius = -1;
    let shadowBlur = -1;
    for (const rawCls of classes) {
      const parts = rawCls.replace(/^!/, '').split(':');
      const base = (parts.pop() ?? '').replace(/^!/, '');
      const variants = parts;
      const stateVariant = variants.find((v) =>
        /^(hover|focus|focus-visible|focus-within|active|disabled|group-hover|aria-disabled|dark|peer-|invalid|aria-invalid)/.test(
          v,
        ),
      );
      for (const v of variants) {
        if (v === 'hover' || v === 'group-hover') this.facts.states.hover++;
        if (v === 'focus' || v === 'focus-visible' || v === 'focus-within')
          this.facts.states.focus++;
        if (v === 'disabled' || v === 'aria-disabled') this.facts.states.disabled++;
        if (v === 'invalid' || v === 'aria-invalid' || v.startsWith('peer-invalid'))
          this.facts.states.errorState = true;
      }
      if (variants.some((v) => v.startsWith('focus'))) {
        if (/^(ring|outline-(?!none)|border|shadow|bg-|underline)/.test(base))
          st.flags.add('focus-replacement');
      }
      if (base === 'outline-none' || base === 'outline-0') st.flags.add('outline-none');
      const primary = !stateVariant;
      let m: RegExpExecArray | null;

      // Typography
      if ((m = /^text-(xs|sm|base|lg|[2-9]?xl)$/.exec(base))) {
        const n = TW_TEXT_SIZES[m[1] ?? ''];
        if (n !== undefined) {
          this.facts.fontSizes.push(n);
          if (primary) st.size = n;
        }
        continue;
      }
      if ((m = /^text-\[(\d*\.?\d+(?:px|rem|em|pt))\]$/.exec(base))) {
        const n = parseLength(m[1] ?? '');
        if (n !== null) {
          this.facts.fontSizes.push(round1(n));
          if (primary) st.size = n;
        }
        continue;
      }
      if (
        (m = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.exec(
          base,
        ))
      ) {
        const n = TW_WEIGHTS[m[1] ?? ''] ?? 400;
        this.facts.fontWeights.push(n);
        if (primary) st.weight = n;
        continue;
      }
      if (base === 'font-sans') {
        this.facts.fontFamilies.push('default-sans');
        continue;
      }
      if (base === 'font-serif') {
        this.facts.fontFamilies.push('default-serif');
        continue;
      }
      if (base === 'font-mono') {
        this.facts.monoFamilies.push('default-mono');
        continue;
      }
      if ((m = /^font-\[(.+)\]$/.exec(base))) {
        this.family((m[1] ?? '').replace(/_/g, ' '));
        continue;
      }
      if (base === 'text-center' && primary) st.centered = true;
      if (base === 'uppercase') st.flags.add('uppercase');
      if (/^tracking-(wide|wider|widest|\[)/.test(base)) st.flags.add('tracking');
      if (base === 'bg-clip-text') this.facts.ai.gradientText = true;
      if (base === 'text-transparent') st.flags.add('transparent');

      // Colors
      if (
        (m =
          /^(text|bg|from|via|to|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|divide|outline|decoration|accent|caret|placeholder|shadow)-(.+)$/.exec(
            base,
          ))
      ) {
        const kind = m[1] ?? '';
        const c = twColorToken(m[2] ?? '');
        if (c) {
          this.addColor(c, base);
          if (kind === 'text' && primary) st.fg = c;
          else if (kind === 'bg' && primary) st.bg = c;
          else if (kind === 'from' || kind === 'via' || kind === 'to') {
            gradientStops.push(c);
          } else if (kind === 'shadow' && chroma(c) > 0.25) {
            this.facts.effects.push(`colored shadow ${base} on ${where}`);
          }
          continue;
        }
      }
      if (/^bg-(gradient-to-|linear-to-|linear-\d|radial|conic)/.test(base)) {
        hasGradient = true;
        continue;
      }

      // Shape
      if (
        (m =
          /^rounded(?:-(?:t|r|b|l|tl|tr|bl|br|s|e|ss|se|es|ee))?(?:-(none|sm|md|lg|xl|2xl|3xl|full|\[[^\]]+\]))?$/.exec(
            base,
          ))
      ) {
        const key = m[1] ?? '';
        let n: number | null | undefined;
        if (key.startsWith('[')) n = parseLength(key.slice(1, -1));
        else n = TW_RADII[key];
        if (n !== null && n !== undefined) {
          this.facts.radii.push(n);
          radius = Math.max(radius, n);
        }
        continue;
      }
      if ((m = /^shadow(?:-(sm|md|lg|xl|2xl|inner|none))?$/.exec(base))) {
        const key = m[1] ?? '';
        if (key !== 'none') {
          const blur = TW_SHADOW_BLUR[key] ?? 3;
          this.facts.shadows.push({ value: base, blur, colored: false });
          shadowBlur = Math.max(shadowBlur, blur);
        }
        continue;
      }

      // Spacing
      if (
        (m =
          /^-?(p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(\d+(?:\.\d+)?|\[[^\]]+\])$/.exec(
            base,
          ))
      ) {
        const v = m[2] ?? '';
        const n = v.startsWith('[') ? parseLength(v.slice(1, -1)) : parseFloat(v) * 4;
        if (n !== null && Number.isFinite(n) && n !== 0)
          this.facts.spacing.push(round1(Math.abs(n)));
        continue;
      }

      // Sizes for touch targets
      if ((m = /^(h|size|min-h)-(\d+(?:\.\d+)?|\[[^\]]+\])$/.exec(base)) && primary) {
        const v = m[2] ?? '';
        const n = v.startsWith('[') ? parseLength(v.slice(1, -1)) : parseFloat(v) * 4;
        if (n !== null && Number.isFinite(n))
          st.height = m[1] === 'min-h' ? Math.max(st.height ?? 0, n) : n;
        continue;
      }

      // Effects
      if (/^(backdrop-blur|blur|drop-shadow)(-|$)/.test(base)) {
        this.facts.effects.push(`${base} on ${where}`);
        continue;
      }
      if (/^animate-(pulse|bounce|ping)$/.test(base)) {
        this.facts.effects.push(`${base} on ${where}`);
        continue;
      }
    }
    if (hasGradient || gradientStops.length >= 2) {
      this.addGradient(`gradient on ${where}`, gradientStops);
      st.bgGradient = gradientStops;
    }
    if (radius >= 12 && radius < 9999 && shadowBlur >= 6) this.facts.ai.roundedShadowCards++;
    if (st.flags.has('outline-none') && !st.flags.has('focus-replacement')) {
      this.facts.focus.removed = true;
      this.facts.focus.evidence.push(`outline-none on <${tag}>`);
    } else if (st.flags.has('focus-replacement')) this.focusReplacement = true;
    if (
      st.flags.has('uppercase') &&
      st.flags.has('tracking') &&
      (st.size === undefined || st.size <= 14)
    ) {
      this.facts.eyebrows.push(where);
    }
    return st;
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/* ------------------------------------------------------------------------------------------ */
/* Markup                                                                                     */
/* ------------------------------------------------------------------------------------------ */

const TAG_RE =
  /<!--[\s\S]*?-->|<\/([A-Za-z][\w.:-]*)?\s*>|<([A-Za-z][\w.:-]*)((?:[^>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*)>|<>/g;
const ATTR_RE =
  /([\w:.@-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\})/g;
const VOID = new Set([
  'img',
  'input',
  'br',
  'hr',
  'meta',
  'link',
  'source',
  'area',
  'col',
  'embed',
  'track',
  'wbr',
  'base',
]);
const VISIBLE_ATTRS = new Set(['placeholder', 'aria-label', 'title', 'alt', 'label']);

interface OpenEl {
  tag: string;
  style: ElStyle;
  text: string;
  isButton: boolean;
  isHeading: boolean;
}

function stringLiterals(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
    out.push((m[1] ?? m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, ' '));
  }
  return out;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, d: string) => safeFromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => safeFromCodePoint(parseInt(h, 16)));
}

function safeFromCodePoint(n: number): string {
  try {
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  } catch {
    return '';
  }
}

function cleanTextSegment(seg: string, jsx: boolean): string {
  let s = seg;
  if (jsx) {
    s = s.replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, ' ');
    s = s.replace(/\{\s*(['"`])([^'"`{}]*)\1\s*\}/g, ' $2 ');
    for (let i = 0; i < 3; i++) s = s.replace(/\{[^{}]*\}/g, ' ');
    if (/[{};]|=>|&&|\|\||\bconst\b|\bimport\b|\breturn\b/.test(s)) return '';
  }
  return decodeEntities(s).replace(/\s+/g, ' ').trim();
}

function walkMarkup(src: string, col: Collector, jsx: boolean): void {
  const stack: OpenEl[] = [];
  let last = 0;
  const pushText = (seg: string): void => {
    if (stack.length === 0) return;
    const t = cleanTextSegment(seg, jsx);
    if (!t) return;
    col.addText(t);
    for (const el of stack) el.text += ` ${t}`;
  };
  const close = (el: OpenEl): void => {
    const text = el.text.replace(/\s+/g, ' ').trim();
    if (el.isHeading && text) col.facts.headings.push(text.slice(0, 160));
    if (el.isButton && text) col.facts.buttons.push(text.slice(0, 80));
  };

  for (const m of src.matchAll(TAG_RE)) {
    const idx = m.index ?? 0;
    pushText(src.slice(last, idx));
    last = idx + m[0].length;
    if (m[0].startsWith('<!--')) continue;
    if (m[0] === '<>') {
      stack.push({ tag: '', style: {}, text: '', isButton: false, isHeading: false });
      continue;
    }
    if (m[0].startsWith('</')) {
      const name = (m[1] ?? '').toLowerCase();
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i]?.tag === name) {
          const popped = stack.splice(i);
          for (let j = popped.length - 1; j >= 0; j--) {
            const el = popped[j];
            if (el) close(el);
          }
          break;
        }
      }
      continue;
    }
    const rawTag = m[2] ?? '';
    const tag = rawTag.toLowerCase();
    let attrs = m[3] ?? '';
    const selfClosing = attrs.trimEnd().endsWith('/');
    if (selfClosing) attrs = attrs.trimEnd().slice(0, -1);

    const attrMap: Record<string, string> = {};
    const classes: string[] = [];
    let inlineStyle: Decl[] = [];
    for (const a of attrs.matchAll(ATTR_RE)) {
      const name = (a[1] ?? '').toLowerCase();
      const quoted = a[2] ?? a[3];
      const braced = a[4];
      const value = quoted ?? braced ?? '';
      attrMap[name] = value;
      if (name === 'class' || name === 'classname' || name === ':class') {
        const strs = quoted !== undefined ? [quoted] : stringLiterals(value);
        for (const s of strs) for (const c of s.split(/\s+/)) if (c) classes.push(c);
      } else if (name === 'style') {
        inlineStyle = quoted !== undefined ? parseDecls(quoted) : parseStyleObject(value);
      } else if (VISIBLE_ATTRS.has(name)) {
        const strs = quoted !== undefined ? [quoted] : stringLiterals(value);
        for (const s of strs) col.addText(decodeEntities(s));
      } else if (
        name === 'fill' ||
        name === 'stroke' ||
        name === 'color' ||
        name === 'stop-color' ||
        name === 'stopcolor'
      ) {
        const c = parseColor(value.replace(/['"]/g, ''));
        if (c && value !== 'currentColor') col.addColor(c, `${name} attribute`);
      }
    }
    const bare = ` ${attrs.replace(ATTR_RE, ' ')} `;
    const hasAttr = (n: string): boolean =>
      attrMap[n] !== undefined || new RegExp(`\\s${n}(?=[\\s/]|$)`).test(bare);

    const where = `<${rawTag}${classes.length ? ` class="${classes.slice(0, 4).join(' ')}${classes.length > 4 ? ' ...' : ''}"` : ''}>`;
    const style: ElStyle & { flags?: Set<string>; height?: number } = col.classes(
      classes,
      tag,
      where,
    );
    // Inline style declarations.
    for (const d of inlineStyle) {
      const v = col.decl(d.prop, d.value, where);
      if (d.prop === 'font-size') style.size = parseFontSize(v) ?? style.size;
      if (d.prop === 'font-weight') style.weight = parseWeight(v) ?? style.weight;
      if (d.prop === 'color') style.fg = parseColor(v) ?? style.fg;
      if (d.prop === 'background' || d.prop === 'background-color')
        style.bg = parseColor(v) ?? style.bg;
      if (d.prop === 'text-align' && v.trim() === 'center') style.centered = true;
      if ((d.prop === 'height' || d.prop === 'min-height') && parseLength(v) !== null)
        style.height = parseLength(v) ?? undefined;
      if (d.prop === 'outline' && /^(none|0)$/.test(v.trim())) {
        col.facts.focus.removed = true;
        col.facts.focus.evidence.push(`inline outline: none on ${where}`);
      }
    }

    const role = (attrMap['role'] ?? '').toLowerCase();
    const isButton =
      tag === 'button' ||
      role === 'button' ||
      (tag === 'a' && classes.some((c) => /^(btn|button)\b/.test(c) || /^bg-/.test(c))) ||
      (tag === 'input' && /submit|button/.test(attrMap['type'] ?? ''));
    const isInput =
      (tag === 'input' && !/hidden|submit|button/.test(attrMap['type'] ?? '')) ||
      tag === 'select' ||
      tag === 'textarea';
    const isHeading = /^h[1-6]$/.test(tag);

    if (isButton) col.facts.states.buttons++;
    if (isInput) col.facts.states.inputs++;
    if (tag === 'form') col.facts.states.forms++;
    if (tag === 'ul' || tag === 'ol' || tag === 'table') col.facts.states.lists++;
    if (hasAttr('disabled') || attrMap['aria-disabled'] !== undefined) col.facts.states.disabled++;
    if (attrMap['aria-invalid'] !== undefined) col.facts.states.errorState = true;

    if (tag === 'img') {
      col.facts.images++;
      if (!hasAttr('alt')) col.facts.imagesWithoutAlt++;
    }

    // Touch targets on interactive elements.
    if (
      (isButton || tag === 'a' || isInput) &&
      style.height !== undefined &&
      style.height > 0 &&
      style.height < 44
    ) {
      col.facts.smallTargets.push(`${where} (${round1(style.height)}px tall)`);
    }

    // Ancestors for inherited size, weight, background and centering.
    const chain = [...stack].reverse();
    if (tag === 'h1' && (style.centered || chain.some((el) => el.style.centered)))
      col.facts.ai.centeredHero = true;

    if (
      style.fg &&
      style.fg.a > 0.05 &&
      !(style as { flags?: Set<string> }).flags?.has('transparent')
    ) {
      const size = style.size ?? chain.find((el) => el.style.size !== undefined)?.style.size ?? 16;
      const weight =
        style.weight ??
        chain.find((el) => el.style.weight !== undefined)?.style.weight ??
        (isHeading ? 700 : 400);
      let bgs: RGBA[] | null = null;
      for (const el of [{ style } as { style: ElStyle }, ...chain]) {
        if (el.style.bg && el.style.bg.a > 0.05) {
          bgs = [el.style.bg];
          break;
        }
        if (el.style.bgGradient && el.style.bgGradient.length) {
          bgs = el.style.bgGradient;
          break;
        }
      }
      if (bgs) {
        const base = { r: 255, g: 255, b: 255, a: 1 };
        for (const b of bgs) {
          const bg = b.a < 1 ? composite(b, base) : b;
          col.facts.colorPairs.push({ fg: style.fg, bg, size, weight, where, explicit: true });
        }
      }
    }

    const el: OpenEl = { tag, style, text: '', isButton, isHeading };
    if (tag === 'script' || tag === 'style') {
      // Skip the body of script and style; style bodies are parsed as CSS separately.
      const end = src.toLowerCase().indexOf(`</${tag}`, last);
      last = end === -1 ? src.length : end;
      continue;
    }
    if (!selfClosing && !VOID.has(tag)) {
      if (stack.length < 300) stack.push(el);
    } else close(el);
  }
  pushText(src.slice(last));
  for (let j = stack.length - 1; j >= 0; j--) {
    const el = stack[j];
    if (el) close(el);
  }
}

/* ------------------------------------------------------------------------------------------ */
/* Entry                                                                                      */
/* ------------------------------------------------------------------------------------------ */

export function detectKind(input: string, filename?: string): CodeKind {
  const ext = (filename ?? '').toLowerCase().split('.').pop() ?? '';
  if (['css', 'scss', 'sass', 'less', 'pcss'].includes(ext)) return 'css';
  if (['jsx', 'tsx', 'js', 'ts', 'mdx'].includes(ext)) return 'jsx';
  if (['html', 'htm', 'vue', 'svelte', 'astro'].includes(ext)) return 'html';
  const head = input.slice(0, 20_000);
  const hasTags = /<[A-Za-z][\w.-]*(\s[^>]*)?>/.test(head);
  if (hasTags && /className=|\bimport\s|\bexport\s|return\s*\(|=>\s*\(/.test(head)) return 'jsx';
  if (
    hasTags &&
    /<(html|body|div|section|main|header|p|span|button|a|img|style|template|h[1-6]|ul|form)\b/i.test(
      head,
    )
  )
    return 'html';
  if (/[^{}]+\{[^{}]*[a-z-]+\s*:[^{}]*\}/i.test(head)) return 'css';
  return 'text';
}

const SENTENCE_RE = /\b[A-Z][\w'-]*(\s+[\w'-]+)+/;

/** Parse pasted code into facts for the rules. Never throws. */
export function parseCode(input: unknown, filename?: string): CodeFacts {
  let src = typeof input === 'string' ? input : input == null ? '' : String(input);
  const length = src.length;
  const truncated = src.length > MAX_INPUT;
  if (truncated) src = src.slice(0, MAX_INPUT);
  // Drop control characters from binary pastes; keep tabs and newlines.
  // eslint-disable-next-line no-control-regex
  src = src.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
  let kind: CodeKind = 'text';
  try {
    kind = detectKind(src, filename);
  } catch {
    kind = 'text';
  }
  const col = new Collector(kind, length, truncated);
  try {
    run(src, kind, col);
  } catch {
    // Partial facts are still useful; never surface parser errors to the user.
  }
  finish(col, src, kind);
  return col.facts;
}

function run(src: string, kind: CodeKind, col: Collector): void {
  const cssSources: string[] = [];
  if (kind === 'css') cssSources.push(src);
  else if (kind !== 'text') {
    for (const m of src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi))
      cssSources.push(m[1] ?? '');
    if (kind === 'jsx') {
      for (const m of src.matchAll(
        /(?:styled(?:\.\w+|\([^)]*\))|css|createGlobalStyle|keyframes)\s*`([^`]*)`/g,
      ))
        cssSources.push(m[1] ?? '');
    }
  }
  const rules = cssSources.flatMap((c) => parseCssRules(c));
  // Custom properties first, so var() resolves regardless of order.
  for (const r of rules)
    for (const d of r.decls) if (d.prop.startsWith('--')) col.vars[d.prop] = d.value;
  // Page background first so translucent backgrounds composite over it.
  for (const r of rules) {
    if (/(^|,)\s*(html|body|:root)\s*(,|$)/.test(r.selector)) {
      for (const d of r.decls) {
        if (d.prop === 'background' || d.prop === 'background-color') {
          const c = parseColor(col.resolve(d.value).trim());
          if (c && c.a >= 0.99) col.pageBg = c;
        }
      }
    }
  }
  for (const r of rules) col.rule(r);

  if (kind === 'html' || kind === 'jsx') {
    let markup = src;
    if (kind === 'html') markup = markup.replace(/<script\b[\s\S]*?<\/script>/gi, ' ');
    walkMarkup(markup, col, kind === 'jsx');
    // next/font imports name the typeface.
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]next\/font\/google['"]/g)) {
      for (const name of (m[1] ?? '').split(',')) {
        const n = name
          .trim()
          .split(/\s+as\s+/)[0]
          ?.replace(/_/g, ' ')
          .trim()
          .toLowerCase();
        if (n) col.facts.fontFamilies.push(n);
      }
    }
    if (kind === 'jsx') {
      // Copy in data arrays and props: string literals that read like sentences or hold emoji.
      const noImports = src.replace(/^\s*import[^\n]*$/gm, ' ');
      for (const lit of stringLiterals(noImports)) {
        if (lit.length > 300) continue;
        const hasEmoji = findEmoji(lit).length > 0;
        const looksLikeCopy =
          SENTENCE_RE.test(lit) && !/^[a-z0-9:[\]/.!#_\s-]+$/.test(lit) && !/[{}<>;=]/.test(lit);
        if (hasEmoji || looksLikeCopy) col.addText(lit);
      }
    }
  }
  if (kind === 'text') {
    for (const line of src.split(/\n+/)) col.addText(line.slice(0, 500));
  }

  // Heuristic states from raw text.
  if (/\.map\(/.test(src)) col.facts.states.lists++;
  if (
    /aria-invalid|:invalid|\berror\b|\binvalid\b|text-red-|border-red-|text-destructive|is-invalid|errorMessage/i.test(
      src,
    )
  )
    col.facts.states.errorState = true;
  if (
    /\bempty\b|no results|nothing (here|yet|found)|\.length\s*===?\s*0|!\w+(\?)?\.length\b|\bno \w+ yet\b/i.test(
      src,
    )
  )
    col.facts.states.emptyState = true;
  if (/<form\b/i.test(src) && col.facts.states.forms === 0) col.facts.states.forms = 1;
}

function finish(col: Collector, src: string, kind: CodeKind): void {
  const f = col.facts;
  try {
    // Loose CSS pairs: compare text colors with the page background, but only report the
    // ones that fail against every declared background (otherwise the real one is unknown).
    if (col.loosePairs.length) {
      const page = col.pageBg;
      const bgs = col.declaredBgs;
      for (const p of col.loosePairs) {
        const candidates = page ? [page] : [];
        if (!candidates.length) continue;
        const passesSomewhere = bgs.some((b) => contrastOk(p.fg, b, p.size, p.weight));
        if (!passesSomewhere)
          for (const b of candidates)
            f.colorPairs.push({
              fg: p.fg,
              bg: b,
              size: p.size,
              weight: p.weight,
              where: p.where,
              explicit: false,
            });
      }
    }
    if (col.focusReplacement) f.focus.replaced = true;
    f.ai.roundedShadowCards += col.cssCards;

    // Emoji in visible text.
    f.texts = [...new Set(f.texts)];
    for (const t of f.texts) f.emoji.push(...findEmoji(t));

    // AI-default signals.
    const families = new Set(f.fontFamilies);
    f.ai.defaultFontOnly =
      kind !== 'text' &&
      src.trim().length > 0 &&
      [...families].every((x) => DEFAULT_FAMILIES.has(x));
    const sig: string[] = [];
    if (f.ai.purpleGradient) sig.push('indigo or purple gradient');
    if (f.ai.gradientText) sig.push('gradient text (background-clip: text)');
    if (f.ai.roundedShadowCards >= 2)
      sig.push(`${f.ai.roundedShadowCards} rounded cards with large shadows`);
    if (f.ai.centeredHero) sig.push('centered hero headline');
    if (f.ai.defaultFontOnly && (f.texts.length > 0 || f.fontSizes.length > 0))
      sig.push(
        families.size
          ? `default typeface only (${[...families].join(', ')})`
          : 'no typeface chosen',
      );
    f.ai.signals = sig;
  } catch {
    // Keep whatever was collected.
  }
}

function contrastOk(fg: RGBA, bg: RGBA, size: number, weight: number): boolean {
  const c = fg.a < 1 ? composite(fg, bg) : fg;
  const ratio = contrastRatio(c, bg);
  const large = size >= 24 || (size >= 18.66 && weight >= 700);
  return ratio >= (large ? 3 : 4.5);
}

/** Hex for evidence strings. */
export function hex(c: RGBA): string {
  return toHex({ ...c, a: 1 });
}
