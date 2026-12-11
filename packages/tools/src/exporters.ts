/**
 * Design system exporters (CLAUDE.md section 14): render one merged system in every export
 * format. Every output carries a credit line linking back to 1press (section 24, pull loop).
 * The API is format-id based so a shared exporter (P6-06) can replace it later.
 */
import { contrastRatio, normalizeHex, parseColor, toHex, toHslTriplet } from '@1press/taste/color';
import {
  completeSystem,
  creditLine,
  oneLine,
  safeCreditUrl,
  systemPrompt,
  type CompleteSystem,
} from './system';
import type { Ramp, ThemeColors, ToolTokens } from './types';
import { RAMP_STEPS } from './types';

export type ExportFormatId =
  'css' | 'w3c' | 'tailwind' | 'shadcn' | 'react-native' | 'figma' | 'claude-md' | 'cursorrules';

export interface ExportFormat {
  id: ExportFormatId;
  label: string;
  filename: string;
  mime: string;
}

export const EXPORT_FORMATS: ExportFormat[] = [
  { id: 'css', label: 'CSS variables', filename: 'tokens.css', mime: 'text/css' },
  { id: 'w3c', label: 'W3C design tokens', filename: 'tokens.json', mime: 'application/json' },
  {
    id: 'tailwind',
    label: 'Tailwind config',
    filename: 'tailwind.config.js',
    mime: 'text/javascript',
  },
  { id: 'shadcn', label: 'shadcn theme', filename: 'globals.css', mime: 'text/css' },
  {
    id: 'react-native',
    label: 'React Native theme',
    filename: 'theme.ts',
    mime: 'text/typescript',
  },
  { id: 'figma', label: 'Figma tokens', filename: 'figma-tokens.json', mime: 'application/json' },
  { id: 'claude-md', label: 'CLAUDE.md', filename: 'CLAUDE.md', mime: 'text/markdown' },
  { id: 'cursorrules', label: '.cursorrules', filename: '.cursorrules', mime: 'text/plain' },
];

export interface ExportOptions {
  /** Overrides tokens.name. */
  name?: string;
  creditUrl?: string;
  creditName?: string;
}

const THEME_KEYS: (keyof ThemeColors)[] = [
  'canvas',
  'surface',
  'ink',
  'muted',
  'line',
  'accent',
  'accentSoft',
  'onAccent',
  'success',
  'warning',
  'danger',
];
const RAMP_KEYS = ['brand', 'neutral', 'success', 'warning', 'danger'] as const;

/* ---------- small helpers ---------- */

/** Lowercase, ascii, hyphen-separated slug; "design-system" when nothing is left. */
export function slugifyName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
  return slug || 'design-system';
}

function kebab(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

/** A safe token key: [a-z0-9-] only. */
function key(s: string): string {
  return slugifyName(kebab(s));
}

function hex(v: string): string {
  return normalizeHex(v) ?? '#000000';
}

function num(n: number, fallback = 0): number {
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : fallback;
}

/** Text safe inside a block comment. */
function commentText(s: string): string {
  return oneLine(s).replace(/\*\//g, '* /').replace(/\/\*/g, '/ *');
}

/** A raw CSS value (shadow, easing) that cannot close its declaration or rule. */
function cssValue(s: string): string {
  return oneLine(s)
    .replace(/[;{}<>!\\]/g, ' ')
    .replace(/\/\*|\*\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
  '-apple-system',
  'blinkmacsystemfont',
]);

/** Split a family string into clean names and add a generic fallback when none is present. */
function familyList(family: string, fallback: 'serif' | 'sans-serif' | 'monospace'): string[] {
  const names = oneLine(family)
    .split(',')
    .map((n) =>
      n
        .trim()
        .replace(/["'\\;{}<>]/g, '')
        .trim(),
    )
    .filter(Boolean);
  if (!names.some((n) => GENERIC_FAMILIES.has(n.toLowerCase()))) names.push(fallback);
  return names;
}

function cssFontStack(names: string[]): string {
  return names.map((n) => (GENERIC_FAMILIES.has(n.toLowerCase()) ? n : `"${n}"`)).join(', ');
}

function splitTopLevel(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  /** #rrggbb or #rrggbbaa, lowercase. */
  color: string;
  alpha: number;
  rgb: string;
  inset: boolean;
}

/** Parse a CSS box-shadow into layers, or null when it is not a plain shadow. */
function parseShadow(value: string): ShadowLayer[] | null {
  const layers = splitTopLevel(oneLine(value));
  if (!layers.length) return null;
  const out: ShadowLayer[] = [];
  for (const layer of layers) {
    const parts = layer.match(/[a-z-]+\([^)]*\)|[^\s]+/gi) ?? [];
    let inset = false;
    const lengths: number[] = [];
    let color = parseColor('rgba(0, 0, 0, 1)');
    for (const p of parts) {
      if (p.toLowerCase() === 'inset') inset = true;
      else if (/^-?(\d+\.?\d*|\.\d+)(px)?$/.test(p)) lengths.push(parseFloat(p));
      else {
        const c = parseColor(p);
        if (!c) return null;
        color = c;
      }
    }
    if (lengths.length < 2 || lengths.length > 4 || !color) return null;
    out.push({
      x: lengths[0] ?? 0,
      y: lengths[1] ?? 0,
      blur: lengths[2] ?? 0,
      spread: lengths[3] ?? 0,
      color: toHex(color, true),
      alpha: Math.round(color.a * 1000) / 1000,
      rgb: toHex(color),
      inset,
    });
  }
  return out;
}

const EASING_KEYWORDS: Record<string, [number, number, number, number]> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
};

function parseEasing(value: string): [number, number, number, number] | null {
  const v = oneLine(value).toLowerCase();
  const kw = EASING_KEYWORDS[v];
  if (kw) return kw;
  const m = /^cubic-bezier\(([^)]*)\)$/.exec(v);
  if (!m) return null;
  const n = (m[1] ?? '').split(',').map((s) => parseFloat(s));
  if (n.length !== 4 || n.some((x) => !Number.isFinite(x))) return null;
  return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 0];
}

/** Pick ink or canvas, whichever reads better on the background. */
function readableOn(bg: string, a: string, b: string): string {
  return contrastRatio(a, bg) >= contrastRatio(b, bg) ? a : b;
}

function hsl(v: string): string {
  const c = parseColor(v);
  return c ? toHslTriplet(c) : '0 0% 0%';
}

function json(v: unknown): string {
  return JSON.stringify(v, null, 2);
}

interface Ctx {
  sys: CompleteSystem;
  name: string;
  slug: string;
  credit: string;
  creditUrl: string;
  creditName?: string;
}

/* ---------- css ---------- */

function cssThemeVars(t: ThemeColors, indent: string): string[] {
  return THEME_KEYS.map((k) => `${indent}--color-${kebab(k)}: ${hex(t[k])};`);
}

function css(ctx: Ctx): string {
  const { sys } = ctx;
  const { color, type, space } = sys;
  const i = '  ';
  const out: string[] = [];
  out.push(`/* ${commentText(ctx.credit)} */`);
  out.push(':root {');
  out.push(`${i}color-scheme: light;`);
  out.push(...cssThemeVars(color.light, i));
  for (const r of RAMP_KEYS) {
    for (const step of RAMP_STEPS) out.push(`${i}--${r}-${step}: ${hex(color.ramps[r][step])};`);
  }
  out.push(`${i}--font-head: ${cssFontStack(familyList(type.headFamily, 'serif'))};`);
  out.push(`${i}--font-body: ${cssFontStack(familyList(type.bodyFamily, 'sans-serif'))};`);
  out.push(`${i}--font-mono: ${cssFontStack(familyList(type.monoFamily, 'monospace'))};`);
  out.push(`${i}--font-weight-head: ${num(type.headWeight, 500)};`);
  out.push(`${i}--font-weight-body: ${num(type.bodyWeight, 400)};`);
  out.push(`${i}--font-weight-strong: ${num(type.strongWeight, 600)};`);
  for (const st of type.steps) {
    out.push(`${i}--${key(st.name)}: ${num(st.size)}px;`);
    out.push(`${i}--leading-${key(st.name)}: ${num(st.lineHeight)};`);
  }
  out.push(`${i}--grid: ${num(space.grid)}px;`);
  for (const [k, v] of Object.entries(space.space)) out.push(`${i}--${key(k)}: ${num(v)}px;`);
  for (const [k, v] of Object.entries(space.radius))
    out.push(`${i}--radius-${key(k)}: ${num(v)}px;`);
  for (const [k, v] of Object.entries(space.shadow))
    out.push(`${i}--shadow-${key(k)}: ${cssValue(v)};`);
  for (const [k, v] of Object.entries(space.motion.durations))
    out.push(`${i}--duration-${key(k)}: ${num(v)}ms;`);
  for (const [k, v] of Object.entries(space.motion.easing))
    out.push(`${i}--ease-${key(k)}: ${cssValue(v)};`);
  if (sys.icons) {
    out.push(`${i}--icon-size: ${num(sys.icons.size)}px;`);
    out.push(`${i}--icon-stroke: ${num(sys.icons.stroke)};`);
  }
  out.push(`${i}--focus-ring: var(--color-accent);`);
  out.push('}');
  out.push('');
  out.push('[data-theme="dark"] {');
  out.push(`${i}color-scheme: dark;`);
  out.push(...cssThemeVars(color.dark, i));
  out.push('}');
  out.push('');
  out.push('@media (prefers-color-scheme: dark) {');
  out.push(`${i}:root:not([data-theme="light"]) {`);
  out.push(`${i}${i}color-scheme: dark;`);
  out.push(...cssThemeVars(color.dark, i + i));
  out.push(`${i}}`);
  out.push('}');
  return out.join('\n') + '\n';
}

/* ---------- w3c design tokens ---------- */

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function dtcgShadow(v: string): Json {
  const layers = parseShadow(v);
  if (!layers) return { $value: cssValue(v), $description: 'CSS box-shadow' };
  const vals: Json[] = layers.map((l) => {
    const o: { [k: string]: Json } = {
      color: l.color,
      offsetX: `${num(l.x)}px`,
      offsetY: `${num(l.y)}px`,
      blur: `${num(l.blur)}px`,
      spread: `${num(l.spread)}px`,
    };
    if (l.inset) o.inset = true;
    return o;
  });
  return { $type: 'shadow', $value: vals.length === 1 ? (vals[0] ?? null) : vals };
}

function dtcgEasing(v: string): Json {
  const e = parseEasing(v);
  return e ? { $type: 'cubicBezier', $value: e } : { $value: cssValue(v) };
}

function rampGroup(r: Ramp, wrap: (v: string) => Json): { [k: string]: Json } {
  const g: { [k: string]: Json } = {};
  for (const step of RAMP_STEPS) g[step] = wrap(hex(r[step]));
  return g;
}

function themeGroup(t: ThemeColors, wrap: (v: string) => Json): { [k: string]: Json } {
  const g: { [k: string]: Json } = {};
  for (const k of THEME_KEYS) g[kebab(k)] = wrap(hex(t[k]));
  return g;
}

function meta(ctx: Ctx, format: string): Json {
  const m: { [k: string]: Json } = {
    name: ctx.name,
    slug: ctx.slug,
    credit: ctx.credit,
    url: ctx.creditUrl,
    format,
  };
  if (ctx.creditName) m.creditName = oneLine(ctx.creditName);
  return m;
}

function w3c(ctx: Ctx): string {
  const { color, type, space } = ctx.sys;
  const c = (v: string): Json => ({ $type: 'color', $value: v });
  const dim = (n: number): Json => ({ $type: 'dimension', $value: `${num(n)}px` });

  const colorGroup: { [k: string]: Json } = {
    light: themeGroup(color.light, c),
    dark: themeGroup(color.dark, c),
  };
  for (const r of RAMP_KEYS) colorGroup[r] = rampGroup(color.ramps[r], c);

  const size: { [k: string]: Json } = {};
  const lineHeight: { [k: string]: Json } = {};
  for (const st of type.steps) {
    size[key(st.name)] = { ...(dim(st.size) as object), $description: oneLine(st.use) } as Json;
    lineHeight[key(st.name)] = { $type: 'number', $value: num(st.lineHeight) };
  }
  const record = (r: Record<string, number>): { [k: string]: Json } =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [key(k), dim(v)]));

  const doc: { [k: string]: Json } = {
    $description: ctx.credit,
    $extensions: { 'com.1press': meta(ctx, 'w3c-design-tokens') },
    color: colorGroup,
    font: {
      family: {
        head: { $type: 'fontFamily', $value: familyList(type.headFamily, 'serif') },
        body: { $type: 'fontFamily', $value: familyList(type.bodyFamily, 'sans-serif') },
        mono: { $type: 'fontFamily', $value: familyList(type.monoFamily, 'monospace') },
      },
      weight: {
        head: { $type: 'fontWeight', $value: num(type.headWeight, 500) },
        body: { $type: 'fontWeight', $value: num(type.bodyWeight, 400) },
        strong: { $type: 'fontWeight', $value: num(type.strongWeight, 600) },
      },
      size,
      lineHeight,
    },
    space: { grid: dim(space.grid), ...record(space.space) },
    radius: record(space.radius),
    shadow: Object.fromEntries(
      Object.entries(space.shadow).map(([k, v]) => [key(k), dtcgShadow(v)]),
    ),
    duration: Object.fromEntries(
      Object.entries(space.motion.durations).map(([k, v]) => [
        key(k),
        { $type: 'duration', $value: `${num(v)}ms` },
      ]),
    ),
    easing: Object.fromEntries(
      Object.entries(space.motion.easing).map(([k, v]) => [key(k), dtcgEasing(v)]),
    ),
  };
  if (ctx.sys.icons) {
    doc.icon = {
      $description: `${ctx.sys.icons.set} icons`,
      size: dim(ctx.sys.icons.size),
      stroke: { $type: 'number', $value: num(ctx.sys.icons.stroke) },
    };
  }
  return json(doc) + '\n';
}

/* ---------- figma (Tokens Studio) ---------- */

function figma(ctx: Ctx): string {
  const { color, type, space } = ctx.sys;
  const c = (v: string): Json => ({ $type: 'color', $value: v });
  const t = (kind: string, v: Json): Json => ({ $type: kind, $value: v });

  const global: { [k: string]: Json } = {};
  for (const r of RAMP_KEYS) global[r] = rampGroup(color.ramps[r], c);
  global.fontFamilies = {
    head: t('fontFamilies', familyList(type.headFamily, 'serif')[0] ?? 'serif'),
    body: t('fontFamilies', familyList(type.bodyFamily, 'sans-serif')[0] ?? 'sans-serif'),
    mono: t('fontFamilies', familyList(type.monoFamily, 'monospace')[0] ?? 'monospace'),
  };
  global.fontWeights = {
    head: t('fontWeights', String(num(type.headWeight, 500))),
    body: t('fontWeights', String(num(type.bodyWeight, 400))),
    strong: t('fontWeights', String(num(type.strongWeight, 600))),
  };
  global.fontSizes = Object.fromEntries(
    type.steps.map((st) => [key(st.name), t('fontSizes', String(num(st.size)))]),
  );
  global.lineHeights = Object.fromEntries(
    type.steps.map((st) => [key(st.name), t('lineHeights', `${num(st.lineHeight * 100)}%`)]),
  );
  global.spacing = Object.fromEntries(
    Object.entries(space.space).map(([k, v]) => [key(k), t('spacing', String(num(v)))]),
  );
  global.borderRadius = Object.fromEntries(
    Object.entries(space.radius).map(([k, v]) => [key(k), t('borderRadius', String(num(v)))]),
  );
  global.boxShadow = Object.fromEntries(
    Object.entries(space.shadow).map(([k, v]) => {
      const layers = parseShadow(v);
      if (!layers) return [key(k), t('other', cssValue(v))];
      const vals: Json[] = layers.map((l) => ({
        x: String(num(l.x)),
        y: String(num(l.y)),
        blur: String(num(l.blur)),
        spread: String(num(l.spread)),
        color: l.color,
        type: l.inset ? 'innerShadow' : 'dropShadow',
      }));
      return [key(k), t('boxShadow', vals.length === 1 ? (vals[0] ?? null) : vals)];
    }),
  );
  global.duration = Object.fromEntries(
    Object.entries(space.motion.durations).map(([k, v]) => [key(k), t('other', `${num(v)}ms`)]),
  );
  global.easing = Object.fromEntries(
    Object.entries(space.motion.easing).map(([k, v]) => [key(k), t('other', cssValue(v))]),
  );

  const doc: { [k: string]: Json } = {
    $extensions: { 'com.1press': meta(ctx, 'tokens-studio') },
    global,
    light: { color: themeGroup(color.light, c) },
    dark: { color: themeGroup(color.dark, c) },
    $themes: [
      { id: 'light', name: 'Light', selectedTokenSets: { global: 'source', light: 'enabled' } },
      { id: 'dark', name: 'Dark', selectedTokenSets: { global: 'source', dark: 'enabled' } },
    ],
    $metadata: { tokenSetOrder: ['global', 'light', 'dark'] },
  };
  return json(doc) + '\n';
}

/* ---------- tailwind ---------- */

function tailwind(ctx: Ctx): string {
  const { color, type, space } = ctx.sys;
  const ramp = (r: Ramp): Record<string, string> =>
    Object.fromEntries(RAMP_STEPS.map((s) => [s, hex(r[s])]));
  const semantic = (th: ThemeColors): Record<string, Json> => ({
    canvas: hex(th.canvas),
    surface: hex(th.surface),
    ink: hex(th.ink),
    muted: hex(th.muted),
    line: hex(th.line),
    accent: { DEFAULT: hex(th.accent), soft: hex(th.accentSoft), on: hex(th.onAccent) },
    success: hex(th.success),
    warning: hex(th.warning),
    danger: hex(th.danger),
  });
  const colors: { [k: string]: Json } = {};
  for (const r of RAMP_KEYS)
    colors[r === 'success' || r === 'warning' || r === 'danger' ? `${r}-ramp` : r] = ramp(
      color.ramps[r],
    );
  Object.assign(colors, semantic(color.light));
  colors.dark = semantic(color.dark);

  const pxRecord = (r: Record<string, number>): Record<string, string> =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [key(k), `${num(v)}px`]));

  const config = {
    theme: {
      extend: {
        colors,
        fontFamily: {
          head: familyList(type.headFamily, 'serif'),
          body: familyList(type.bodyFamily, 'sans-serif'),
          mono: familyList(type.monoFamily, 'monospace'),
        },
        fontWeight: {
          head: String(num(type.headWeight, 500)),
          body: String(num(type.bodyWeight, 400)),
          strong: String(num(type.strongWeight, 600)),
        },
        fontSize: Object.fromEntries(
          type.steps.map((st) => [
            key(st.name),
            [`${num(st.size)}px`, { lineHeight: String(num(st.lineHeight)) }],
          ]),
        ),
        spacing: pxRecord(space.space),
        borderRadius: pxRecord(space.radius),
        boxShadow: Object.fromEntries(
          Object.entries(space.shadow).map(([k, v]) => [key(k), cssValue(v)]),
        ),
        transitionDuration: Object.fromEntries(
          Object.entries(space.motion.durations).map(([k, v]) => [key(k), `${num(v)}ms`]),
        ),
        transitionTimingFunction: Object.fromEntries(
          Object.entries(space.motion.easing).map(([k, v]) => [key(k), cssValue(v)]),
        ),
      },
    },
  };
  return `/** ${commentText(ctx.credit)} */\n/** @type {import('tailwindcss').Config} */\nmodule.exports = ${json(config)};\n`;
}

/* ---------- shadcn ---------- */

export const SHADCN_VARIABLES = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
  'border',
  'input',
  'ring',
] as const;

function shadcnMap(
  t: ThemeColors,
  mutedBg: string,
): Record<(typeof SHADCN_VARIABLES)[number], string> {
  return {
    background: t.canvas,
    foreground: t.ink,
    card: t.surface,
    'card-foreground': t.ink,
    popover: t.surface,
    'popover-foreground': t.ink,
    primary: t.accent,
    'primary-foreground': t.onAccent,
    secondary: t.accentSoft,
    'secondary-foreground': t.ink,
    muted: mutedBg,
    'muted-foreground': t.muted,
    accent: t.accentSoft,
    'accent-foreground': t.ink,
    destructive: t.danger,
    'destructive-foreground': readableOn(t.danger, '#ffffff', hex(t.ink)),
    border: t.line,
    input: t.line,
    ring: t.accent,
  };
}

function shadcn(ctx: Ctx): string {
  const { color, space } = ctx.sys;
  const radius = space.radius.control ?? Object.values(space.radius)[0] ?? 10;
  const block = (
    selector: string,
    t: ThemeColors,
    mutedBg: string,
    withRadius: boolean,
  ): string[] => {
    const m = shadcnMap(t, mutedBg);
    const lines = [`  ${selector} {`];
    for (const v of SHADCN_VARIABLES) lines.push(`    --${v}: ${hsl(m[v])}; /* ${hex(m[v])} */`);
    if (withRadius) lines.push(`    --radius: ${num(radius)}px;`);
    lines.push('  }');
    return lines;
  };
  const out = [
    `/* ${commentText(ctx.credit)} */`,
    '@layer base {',
    ...block(':root', color.light, color.ramps.neutral['100'], true),
    '',
    ...block('.dark', color.dark, color.ramps.neutral['900'], false),
    '}',
  ];
  return out.join('\n') + '\n';
}

/* ---------- react native ---------- */

function reactNative(ctx: Ctx): string {
  const { color, type, space } = ctx.sys;
  const themeColors = (t: ThemeColors): Record<string, string> =>
    Object.fromEntries(THEME_KEYS.map((k) => [k, hex(t[k])]));
  const ramps: Record<string, Record<string, string>> = {};
  for (const r of RAMP_KEYS)
    ramps[r] = Object.fromEntries(RAMP_STEPS.map((s) => [s, hex(color.ramps[r][s])]));

  const shadows: Record<string, Json> = {};
  for (const [k, v] of Object.entries(space.shadow)) {
    const layers = parseShadow(v);
    const l = layers ? layers[layers.length - 1] : undefined;
    if (!l) continue;
    shadows[key(k)] = {
      shadowColor: l.rgb,
      shadowOffset: { width: num(l.x), height: num(l.y) },
      shadowOpacity: l.alpha,
      shadowRadius: num(l.blur / 2),
      elevation: Math.max(1, Math.round(l.blur / 3)),
    };
  }
  const theme = {
    name: ctx.name,
    credit: ctx.credit,
    colors: { light: themeColors(color.light), dark: themeColors(color.dark), ...ramps },
    fonts: {
      head: familyList(type.headFamily, 'serif')[0] ?? 'serif',
      body: familyList(type.bodyFamily, 'sans-serif')[0] ?? 'sans-serif',
      mono: familyList(type.monoFamily, 'monospace')[0] ?? 'monospace',
    },
    fontWeights: {
      head: String(num(type.headWeight, 500)),
      body: String(num(type.bodyWeight, 400)),
      strong: String(num(type.strongWeight, 600)),
    },
    typeScale: Object.fromEntries(
      type.steps.map((st) => [
        key(st.name),
        { fontSize: num(st.size), lineHeight: Math.round(st.size * st.lineHeight) },
      ]),
    ),
    grid: num(space.grid),
    space: Object.fromEntries(Object.entries(space.space).map(([k, v]) => [key(k), num(v)])),
    radius: Object.fromEntries(Object.entries(space.radius).map(([k, v]) => [key(k), num(v)])),
    shadows,
    motion: {
      durations: Object.fromEntries(
        Object.entries(space.motion.durations).map(([k, v]) => [key(k), num(v)]),
      ),
      easing: Object.fromEntries(
        Object.entries(space.motion.easing).map(([k, v]) => [
          key(k),
          parseEasing(v) ?? cssValue(v),
        ]),
      ),
    },
    ...(ctx.sys.icons
      ? {
          icons: {
            set: ctx.sys.icons.set,
            size: num(ctx.sys.icons.size),
            stroke: num(ctx.sys.icons.stroke),
          },
        }
      : {}),
  };
  return (
    `// ${commentText(ctx.credit)}\n` +
    `export const theme = ${json(theme)} as const;\n\n` +
    'export type Theme = typeof theme;\n' +
    "export type ColorScheme = 'light' | 'dark';\n"
  );
}

/* ---------- markdown and text ---------- */

function claudeMd(ctx: Ctx): string {
  const { color, type, space } = ctx.sys;
  const out: string[] = [];
  out.push(`## Design system: ${ctx.name.replace(/[#`]/g, '')}`);
  out.push('');
  out.push(`Credit: ${ctx.credit}`);
  out.push('');
  out.push('### Colors');
  out.push('');
  out.push('| Role | Light | Dark |');
  out.push('| --- | --- | --- |');
  for (const k of THEME_KEYS)
    out.push(`| ${kebab(k)} | ${hex(color.light[k])} | ${hex(color.dark[k])} |`);
  out.push('');
  out.push(`Brand ramp: ${RAMP_STEPS.map((s) => `${s} ${hex(color.ramps.brand[s])}`).join(', ')}`);
  out.push('');
  out.push('### Type');
  out.push('');
  out.push(
    `- Headlines: ${cssFontStack(familyList(type.headFamily, 'serif'))}, weight ${num(type.headWeight)}`,
  );
  out.push(
    `- Body: ${cssFontStack(familyList(type.bodyFamily, 'sans-serif'))}, weight ${num(type.bodyWeight)}, emphasis ${num(type.strongWeight)}`,
  );
  out.push(`- Code: ${cssFontStack(familyList(type.monoFamily, 'monospace'))}`);
  out.push(
    `- Scale: ${type.steps.map((st) => `${num(st.size)}px/${num(st.lineHeight)} ${oneLine(st.use)}`).join(', ')}`,
  );
  out.push('');
  out.push('### Space, shape and motion');
  out.push('');
  out.push(
    `- Grid: ${num(space.grid)}px; spacing ${Object.values(space.space)
      .map((v) => `${num(v)}px`)
      .join(', ')}`,
  );
  out.push(
    `- Radius: ${Object.entries(space.radius)
      .map(([k, v]) => `${key(k)} ${num(v)}px`)
      .join(', ')}`,
  );
  for (const [k, v] of Object.entries(space.shadow))
    out.push(`- Shadow ${key(k)}: \`${cssValue(v).replace(/`/g, '')}\``);
  out.push(
    `- Motion: ${Object.entries(space.motion.durations)
      .map(([k, v]) => `${key(k)} ${num(v)}ms`)
      .join(', ')}; ` +
      Object.entries(space.motion.easing)
        .map(([k, v]) => `${key(k)} ${cssValue(v)}`)
        .join(', '),
  );
  out.push('');
  out.push('### Master prompt');
  out.push('');
  out.push(systemPrompt(ctx.sys, { credit: ctx.credit }));
  return out.join('\n') + '\n';
}

function cursorrules(ctx: Ctx): string {
  return `# ${ctx.name} design system\n# ${ctx.credit}\n\n${systemPrompt(ctx.sys, { credit: ctx.credit })}\n`;
}

/* ---------- public API ---------- */

const RENDERERS: Record<ExportFormatId, (ctx: Ctx) => string> = {
  css,
  w3c,
  tailwind,
  shadcn,
  'react-native': reactNative,
  figma,
  'claude-md': claudeMd,
  cursorrules,
};

export function isExportFormat(id: string): id is ExportFormatId {
  return Object.prototype.hasOwnProperty.call(RENDERERS, id);
}

function context(tokens: ToolTokens, opts: ExportOptions): Ctx {
  const sys = completeSystem(opts.name?.trim() ? { ...tokens, name: opts.name } : tokens);
  const name = oneLine(sys.name);
  sys.name = name;
  const creditUrl = safeCreditUrl(opts.creditUrl);
  const ctx: Ctx = {
    sys,
    name,
    slug: slugifyName(name),
    creditUrl,
    credit: creditLine({ name, creditName: opts.creditName, creditUrl }),
  };
  if (opts.creditName) ctx.creditName = opts.creditName;
  return ctx;
}

/** Render a system in one export format. Missing sections are filled with the 1press defaults. */
export function exportSystem(
  tokens: ToolTokens,
  format: ExportFormatId,
  opts: ExportOptions = {},
): string {
  const render = RENDERERS[format];
  if (!render) throw new Error(`Unknown export format: ${String(format)}`);
  return render(context(tokens, opts));
}

/** Render a system in every export format, keyed by format id. */
export function exportAll(
  tokens: ToolTokens,
  opts: ExportOptions = {},
): Record<ExportFormatId, string> {
  const ctx = context(tokens, opts);
  const out = {} as Record<ExportFormatId, string>;
  for (const f of EXPORT_FORMATS) out[f.id] = RENDERERS[f.id](ctx);
  return out;
}
