/**
 * Export a design system version to every format in CLAUDE.md section 14. Every output carries
 * the credit line linking back to https://1press.com/s/<slug> (the pull loop in section 24).
 */
import {
  parseEasing,
  parseShadow,
  validateSystem,
  type DesignSystem,
  type ShadowLayer,
} from './systems';

export const SITE_URL = 'https://1press.com';

export const EXPORT_FORMATS = [
  { id: 'css', label: 'CSS variables', mime: 'text/css' },
  { id: 'dtcg', label: 'W3C design tokens JSON', mime: 'application/json' },
  { id: 'tailwind', label: 'Tailwind config', mime: 'text/javascript' },
  { id: 'shadcn', label: 'shadcn theme', mime: 'text/css' },
  { id: 'react-native', label: 'React Native theme', mime: 'text/plain' },
  { id: 'figma', label: 'Figma tokens (Tokens Studio)', mime: 'application/json' },
  { id: 'claude-md', label: 'CLAUDE.md', mime: 'text/markdown' },
  { id: 'cursorrules', label: '.cursorrules', mime: 'text/plain' },
] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number]['id'];

export interface ExportFile {
  filename: string;
  mime: string;
  body: string;
}

export function isExportFormat(v: string): v is ExportFormat {
  return EXPORT_FORMATS.some((f) => f.id === v);
}

export function systemUrl(slug: string): string {
  return `${SITE_URL}/s/${slug}`;
}

/** One line of plain text credit, safe inside any comment style. */
export function creditLine(s: DesignSystem): string {
  let line = `${s.name} design system v${s.version} from 1press: ${systemUrl(s.slug)}.`;
  const c = s.credit.creator;
  if (c) line += ` Made by ${c.name}${c.url ? ` (${c.url})` : ''}.`;
  const f = s.credit.forkedFrom;
  if (f)
    line += ` Forked from ${f.name}${f.creatorName ? ` by ${f.creatorName}` : ''}: ${systemUrl(f.slug)}.`;
  const i = s.credit.inspiredBy;
  if (i) line += ` In the spirit of ${i.name} (${i.url}), not affiliated.`;
  return line.replace(/\s+/g, ' ').replace(/\*\//g, '* /');
}

/** Export one system version. Throws when the system does not pass validateSystem. */
export function exportSystem(system: DesignSystem, format: ExportFormat): ExportFile {
  const v = validateSystem(system);
  if (!v.ok) throw new Error(`System is not valid: ${v.errors.join('; ')}`);
  const meta = EXPORT_FORMATS.find((f) => f.id === format);
  if (!meta) throw new Error(`Unknown export format: ${format}`);
  const s = system.slug;
  switch (format) {
    case 'css':
      return { filename: 'tokens.css', mime: meta.mime, body: toCss(system) };
    case 'dtcg':
      return { filename: `${s}.tokens.json`, mime: meta.mime, body: toDtcg(system) };
    case 'tailwind':
      return { filename: 'tailwind.config.js', mime: meta.mime, body: toTailwind(system) };
    case 'shadcn':
      return { filename: 'shadcn-theme.css', mime: meta.mime, body: toShadcn(system) };
    case 'react-native':
      return { filename: 'theme.ts', mime: meta.mime, body: toReactNative(system) };
    case 'figma':
      return { filename: `${s}.figma-tokens.json`, mime: meta.mime, body: toFigma(system) };
    case 'claude-md':
      return { filename: 'CLAUDE.md', mime: meta.mime, body: toClaudeMd(system) };
    case 'cursorrules':
      return { filename: '.cursorrules', mime: meta.mime, body: toCursorRules(system) };
  }
}

// ---------------------------------------------------------------------------
// Helpers

const entries = <T>(r: Record<string, T>): [string, T][] => Object.entries(r);

function fontStack(stack: string[]): string {
  const generic = new Set([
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
  ]);
  return stack.map((f) => (generic.has(f) ? f : `"${f}"`)).join(', ');
}

function camel(name: string): string {
  return name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function json(v: unknown): string {
  return JSON.stringify(v, null, 2);
}

/** Hex to the space-separated "H S% L%" form shadcn expects. Alpha is dropped. */
export function hexToHslTriplet(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return `${round(h)} ${round(s * 100)}% ${round(l * 100)}%`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number; a: number } {
  let h = hex.slice(1);
  if (h.length === 3)
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
}

function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The more readable of white or the given dark ink on a background color. */
function onColor(bg: string, ink: string): string {
  return contrastRatio(bg, '#ffffff') >= contrastRatio(bg, ink) ? '#ffffff' : ink;
}

/** Darkest of the two inks, used as text on light accents. */
function darkest(a: string, b: string): string {
  return luminance(a) <= luminance(b) ? a : b;
}

function shadowLayers(value: string): ShadowLayer[] {
  return parseShadow(value) ?? [];
}

/** Split a CSS color into a hex and opacity for platforms that need them apart. */
function colorAndOpacity(color: string): { color: string; opacity: number } {
  if (color.startsWith('#')) {
    const { a } = hexToRgb(color);
    return { color: color.length === 9 ? color.slice(0, 7) : color, opacity: a };
  }
  const nums = (/\(([^)]*)\)/.exec(color)?.[1] ?? '').split(/[\s,/]+/).filter(Boolean);
  if (color.startsWith('rgb') && nums.length >= 3) {
    const hex =
      '#' +
      nums
        .slice(0, 3)
        .map((n) =>
          Math.max(0, Math.min(255, Math.round(parseFloat(n))))
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    const a = nums[3];
    const opacity = a === undefined ? 1 : a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a);
    return { color: hex, opacity };
  }
  return { color, opacity: 1 };
}

// ---------------------------------------------------------------------------
// CSS variables

function cssVars(s: DesignSystem, mode: 'light' | 'dark', indent: string): string[] {
  const t = s.tokens;
  const out: string[] = [];
  for (const [k, v] of entries(t.color[mode])) out.push(`--color-${k}: ${v};`);
  const ramps = t.color.ramps?.[mode] ?? {};
  for (const [name, ramp] of entries(ramps))
    for (const [step, v] of entries(ramp)) out.push(`--color-${name}-${step}: ${v};`);
  if (mode === 'light') {
    for (const [k, f] of entries(t.type.fonts)) {
      out.push(`--font-${k}: ${fontStack(f.stack)};`);
      out.push(`--font-${k}-weight: ${f.weight};`);
    }
    for (const [k, step] of entries(t.type.scale)) {
      out.push(`--text-${k}-size: ${step.size}px;`);
      out.push(`--text-${k}-line-height: ${step.lineHeight};`);
      out.push(`--text-${k}-weight: ${step.weight};`);
    }
    out.push(`--space-base: ${t.spacing.base}px;`);
    for (const [k, v] of entries(t.spacing.scale)) out.push(`--space-${k}: ${v}px;`);
    for (const [k, v] of entries(t.radius)) out.push(`--radius-${k}: ${v}px;`);
    for (const [k, v] of entries(t.shadow)) out.push(`--shadow-${k}: ${v};`);
    for (const [k, v] of entries(t.motion.duration)) out.push(`--duration-${k}: ${v}ms;`);
    for (const [k, v] of entries(t.motion.easing)) {
      const b = parseEasing(v) ?? [0, 0, 1, 1];
      out.push(`--ease-${k}: cubic-bezier(${b.join(', ')});`);
    }
  }
  return out.map((l) => indent + l);
}

function toCss(s: DesignSystem): string {
  return [
    `/* ${creditLine(s)} */`,
    '',
    ':root {',
    ...cssVars(s, 'light', '  '),
    '}',
    '',
    '@media (prefers-color-scheme: dark) {',
    '  :root:not([data-theme="light"]) {',
    ...cssVars(s, 'dark', '    '),
    '  }',
    '}',
    '',
    '[data-theme="dark"] {',
    ...cssVars(s, 'dark', '  '),
    '}',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// W3C design tokens (DTCG format: $value / $type)

function toDtcg(s: DesignSystem): string {
  const t = s.tokens;
  const colorGroup = (mode: 'light' | 'dark') => {
    const g: Record<string, unknown> = {};
    for (const [k, v] of entries(t.color[mode])) g[k] = { $value: v };
    for (const [name, ramp] of entries(t.color.ramps?.[mode] ?? {})) {
      const r: Record<string, unknown> = {};
      for (const [step, v] of entries(ramp)) r[step] = { $value: v };
      g[name] = r;
    }
    return { $type: 'color', ...g };
  };
  const fonts: Record<string, unknown> = { $type: 'fontFamily' };
  const weights: Record<string, unknown> = { $type: 'fontWeight' };
  for (const [k, f] of entries(t.type.fonts)) {
    fonts[k] = { $value: f.stack };
    weights[k] = { $value: f.weight };
  }
  const typography: Record<string, unknown> = { $type: 'typography' };
  for (const [k, step] of entries(t.type.scale)) {
    typography[k] = {
      $value: {
        fontFamily: `{font.family.${step.font ?? 'body'}}`,
        fontSize: `${step.size}px`,
        fontWeight: step.weight,
        lineHeight: step.lineHeight,
        letterSpacing: '0px',
      },
    };
  }
  const dim = (r: Record<string, number>) => {
    const g: Record<string, unknown> = { $type: 'dimension' };
    for (const [k, v] of entries(r)) g[k] = { $value: `${v}px` };
    return g;
  };
  const shadow: Record<string, unknown> = { $type: 'shadow' };
  for (const [k, v] of entries(t.shadow)) {
    shadow[k] = {
      $value: shadowLayers(v).map((l) => ({
        color: l.color,
        offsetX: `${l.x}px`,
        offsetY: `${l.y}px`,
        blur: `${l.blur}px`,
        spread: `${l.spread}px`,
        ...(l.inset ? { inset: true } : {}),
      })),
    };
  }
  const duration: Record<string, unknown> = { $type: 'duration' };
  for (const [k, v] of entries(t.motion.duration)) duration[k] = { $value: `${v}ms` };
  const easing: Record<string, unknown> = { $type: 'cubicBezier' };
  for (const [k, v] of entries(t.motion.easing)) easing[k] = { $value: parseEasing(v) };

  return (
    json({
      $description: creditLine(s),
      $extensions: {
        'com.1press': {
          credit: creditLine(s),
          url: systemUrl(s.slug),
          slug: s.slug,
          version: s.version,
          ...(s.credit.forkedFrom ? { forkedFrom: systemUrl(s.credit.forkedFrom.slug) } : {}),
        },
      },
      color: { light: colorGroup('light'), dark: colorGroup('dark') },
      font: { family: fonts, weight: weights },
      typography,
      spacing: dim(t.spacing.scale),
      radius: dim(t.radius),
      shadow,
      motion: { duration, easing },
    }) + '\n'
  );
}

// ---------------------------------------------------------------------------
// Tailwind config (output for users; 1press itself does not use Tailwind)

function toTailwind(s: DesignSystem): string {
  const t = s.tokens;
  const colors: Record<string, unknown> = {};
  for (const [k, v] of entries(t.color.light))
    colors[k] = { DEFAULT: v, dark: t.color.dark[k] ?? v };
  for (const [name, ramp] of entries(t.color.ramps?.light ?? {})) colors[name] = { ...ramp };
  const fontFamily: Record<string, string[]> = {};
  for (const [k, f] of entries(t.type.fonts)) fontFamily[k] = f.stack;
  const fontSize: Record<string, unknown> = {};
  for (const [k, step] of entries(t.type.scale))
    fontSize[k] = [
      `${step.size / 16}rem`,
      { lineHeight: String(step.lineHeight), fontWeight: String(step.weight) },
    ];
  const px = (r: Record<string, number>) =>
    Object.fromEntries(entries(r).map(([k, v]) => [k, `${v}px`]));
  const config = {
    darkMode: 'class',
    theme: {
      extend: {
        colors,
        fontFamily,
        fontSize,
        spacing: px(t.spacing.scale),
        borderRadius: px(t.radius),
        boxShadow: { ...t.shadow },
        transitionDuration: Object.fromEntries(
          entries(t.motion.duration).map(([k, v]) => [k, `${v}ms`]),
        ),
        transitionTimingFunction: Object.fromEntries(
          entries(t.motion.easing).map(([k, v]) => [
            k,
            `cubic-bezier(${(parseEasing(v) ?? [0, 0, 1, 1]).join(', ')})`,
          ]),
        ),
      },
    },
  };
  return [
    `// ${creditLine(s)}`,
    '// Dark mode: use the -dark shade of each color, e.g. dark:bg-canvas-dark.',
    "/** @type {import('tailwindcss').Config} */",
    `export default ${json(config)};`,
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// shadcn theme: CSS variables in "H S% L%" form for :root and .dark

function shadcnVars(s: DesignSystem, mode: 'light' | 'dark'): [string, string][] {
  const c = s.tokens.color[mode];
  const get = (k: string) => c[k] ?? '#000000';
  const ink = get('ink');
  const darkInk = darkest(s.tokens.color.light.ink ?? ink, s.tokens.color.dark.ink ?? ink);
  const vars: [string, string][] = [
    ['background', get('canvas')],
    ['foreground', ink],
    ['card', get('surface')],
    ['card-foreground', ink],
    ['popover', get('surface')],
    ['popover-foreground', ink],
    ['primary', get('accent')],
    ['primary-foreground', onColor(get('accent'), darkInk)],
    ['secondary', get('accent-soft')],
    ['secondary-foreground', ink],
    ['muted', get('accent-soft')],
    ['muted-foreground', get('muted')],
    ['accent', get('accent-soft')],
    ['accent-foreground', ink],
    ['destructive', get('danger')],
    ['destructive-foreground', onColor(get('danger'), darkInk)],
    ['border', get('line')],
    ['input', get('line')],
    ['ring', get('accent')],
  ];
  return vars.map(([k, v]) => [k, hexToHslTriplet(v)]);
}

function toShadcn(s: DesignSystem): string {
  const r = s.tokens.radius;
  const radiusPx = r.control ?? r.md ?? Object.values(r).find((v) => v < 9999) ?? 8;
  const block = (sel: string, mode: 'light' | 'dark', withRadius: boolean) => [
    `  ${sel} {`,
    ...shadcnVars(s, mode).map(([k, v]) => `    --${k}: ${v};`),
    ...(withRadius ? [`    --radius: ${radiusPx / 16}rem;`] : []),
    '  }',
  ];
  return [
    `/* ${creditLine(s)} */`,
    '/* Paste into your globals.css, replacing the default shadcn variables. */',
    '',
    '@layer base {',
    ...block(':root', 'light', true),
    '',
    ...block('.dark', 'dark', false),
    '}',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// React Native theme (TypeScript object)

function rnTheme(s: DesignSystem) {
  const t = s.tokens;
  const colors = (mode: 'light' | 'dark') =>
    Object.fromEntries(entries(t.color[mode]).map(([k, v]) => [camel(k), v]));
  const firstFont = (stack: string[]) => stack[0] ?? 'System';
  return {
    meta: { credit: creditLine(s), url: systemUrl(s.slug), version: s.version },
    colors: { light: colors('light'), dark: colors('dark') },
    fonts: Object.fromEntries(
      entries(t.type.fonts).map(([k, f]) => [
        camel(k),
        { family: firstFont(f.stack), weight: String(f.weight) },
      ]),
    ),
    text: Object.fromEntries(
      entries(t.type.scale).map(([k, step]) => {
        const font = t.type.fonts[step.font ?? 'body'];
        return [
          camel(k),
          {
            fontFamily: font ? firstFont(font.stack) : 'System',
            fontSize: step.size,
            lineHeight: Math.round(step.size * step.lineHeight),
            fontWeight: String(step.weight),
          },
        ];
      }),
    ),
    spacing: Object.fromEntries(entries(t.spacing.scale).map(([k, v]) => [camel(k), v])),
    radius: Object.fromEntries(entries(t.radius).map(([k, v]) => [camel(k), v])),
    shadow: Object.fromEntries(
      entries(t.shadow).map(([k, v]) => {
        // React Native draws one shadow; use the largest layer.
        const layer = shadowLayers(v).sort((a, b) => b.blur - a.blur)[0];
        if (!layer) return [camel(k), { elevation: 0 }];
        const { color, opacity } = colorAndOpacity(layer.color);
        return [
          camel(k),
          {
            shadowColor: color,
            shadowOffset: { width: layer.x, height: layer.y },
            shadowOpacity: Math.round(opacity * 100) / 100,
            shadowRadius: layer.blur / 2,
            elevation: Math.max(1, Math.round(layer.blur / 2)),
          },
        ];
      }),
    ),
    motion: {
      duration: Object.fromEntries(entries(t.motion.duration).map(([k, v]) => [camel(k), v])),
      easing: Object.fromEntries(
        entries(t.motion.easing).map(([k, v]) => [camel(k), parseEasing(v) ?? [0, 0, 1, 1]]),
      ),
    },
  };
}

function toReactNative(s: DesignSystem): string {
  return [
    `// ${creditLine(s)}`,
    '// Pick colors.light or colors.dark with useColorScheme().',
    `export const theme = ${json(rnTheme(s))} as const;`,
    '',
    'export type Theme = typeof theme;',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Figma tokens (Tokens Studio JSON: sets global, light, dark)

function toFigma(s: DesignSystem): string {
  const t = s.tokens;
  const tok = (value: unknown, type: string) => ({ value, type });
  const colors = (mode: 'light' | 'dark') => {
    const g: Record<string, unknown> = {};
    for (const [k, v] of entries(t.color[mode])) g[k] = tok(v, 'color');
    for (const [name, ramp] of entries(t.color.ramps?.[mode] ?? {}))
      g[name] = Object.fromEntries(entries(ramp).map(([step, v]) => [step, tok(v, 'color')]));
    return { color: g };
  };
  const global = {
    fontFamilies: Object.fromEntries(
      entries(t.type.fonts).map(([k, f]) => [k, tok(f.stack[0] ?? '', 'fontFamilies')]),
    ),
    fontWeights: Object.fromEntries(
      entries(t.type.fonts).map(([k, f]) => [k, tok(String(f.weight), 'fontWeights')]),
    ),
    fontSizes: Object.fromEntries(
      entries(t.type.scale).map(([k, step]) => [k, tok(String(step.size), 'fontSizes')]),
    ),
    lineHeights: Object.fromEntries(
      entries(t.type.scale).map(([k, step]) => [
        k,
        tok(`${Math.round(step.lineHeight * 100)}%`, 'lineHeights'),
      ]),
    ),
    typography: Object.fromEntries(
      entries(t.type.scale).map(([k, step]) => [
        k,
        tok(
          {
            fontFamily: `{fontFamilies.${step.font ?? 'body'}}`,
            fontWeight: String(step.weight),
            fontSize: `{fontSizes.${k}}`,
            lineHeight: `{lineHeights.${k}}`,
          },
          'typography',
        ),
      ]),
    ),
    spacing: Object.fromEntries(
      entries(t.spacing.scale).map(([k, v]) => [k, tok(String(v), 'spacing')]),
    ),
    borderRadius: Object.fromEntries(
      entries(t.radius).map(([k, v]) => [k, tok(String(v), 'borderRadius')]),
    ),
    boxShadow: Object.fromEntries(
      entries(t.shadow).map(([k, v]) => [
        k,
        tok(
          shadowLayers(v).map((l) => ({
            x: String(l.x),
            y: String(l.y),
            blur: String(l.blur),
            spread: String(l.spread),
            color: l.color,
            type: l.inset ? 'innerShadow' : 'dropShadow',
          })),
          'boxShadow',
        ),
      ]),
    ),
    duration: Object.fromEntries(
      entries(t.motion.duration).map(([k, v]) => [k, tok(`${v}ms`, 'other')]),
    ),
    easing: Object.fromEntries(
      entries(t.motion.easing).map(([k, v]) => [
        k,
        tok(`cubic-bezier(${(parseEasing(v) ?? [0, 0, 1, 1]).join(', ')})`, 'other'),
      ]),
    ),
  };
  return (
    json({
      global,
      light: colors('light'),
      dark: colors('dark'),
      $themes: [
        { id: 'light', name: 'Light', selectedTokenSets: { global: 'source', light: 'enabled' } },
        { id: 'dark', name: 'Dark', selectedTokenSets: { global: 'source', dark: 'enabled' } },
      ],
      $metadata: {
        tokenSetOrder: ['global', 'light', 'dark'],
        credit: creditLine(s),
        url: systemUrl(s.slug),
      },
    }) + '\n'
  );
}

// ---------------------------------------------------------------------------
// CLAUDE.md and .cursorrules

function tokenSummary(s: DesignSystem): string[] {
  const t = s.tokens;
  const lines: string[] = [];
  lines.push('| Color | Light | Dark |', '| --- | --- | --- |');
  for (const [k, v] of entries(t.color.light))
    lines.push(`| ${k} | ${v} | ${t.color.dark[k] ?? ''} |`);
  lines.push('');
  lines.push(
    `- Fonts: ${entries(t.type.fonts)
      .map(([k, f]) => `${k} ${f.stack[0] ?? ''} ${f.weight}`)
      .join(', ')}.`,
  );
  lines.push(
    `- Type scale: ${entries(t.type.scale)
      .map(([k, step]) => `${k} ${step.size}px/${step.lineHeight} ${step.weight}`)
      .join(', ')}.`,
  );
  lines.push(
    `- Spacing: ${t.spacing.base}px grid; ${entries(t.spacing.scale)
      .map(([k, v]) => `${k}=${v}px`)
      .join(', ')}.`,
  );
  lines.push(
    `- Radius: ${entries(t.radius)
      .map(([k, v]) => `${k} ${v}px`)
      .join(', ')}.`,
  );
  if (Object.keys(t.shadow).length)
    lines.push(
      `- Shadows: ${entries(t.shadow)
        .map(([k, v]) => `${k} \`${v}\``)
        .join(', ')}.`,
    );
  lines.push(
    `- Motion: ${entries(t.motion.duration)
      .map(([k, v]) => `${k} ${v}ms`)
      .join(', ')}; easing ${entries(t.motion.easing)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}.`,
  );
  return lines;
}

function toClaudeMd(s: DesignSystem): string {
  const lines = [
    `# Design system: ${s.name}`,
    '',
    `> ${creditLine(s)}`,
    '',
    'Follow this design system for every screen you build in this project.',
    '',
  ];
  if (s.description) lines.push(s.description, '');
  lines.push('## Master prompt', '', s.prompt.trim(), '', '## Tokens', '', ...tokenSummary(s), '');
  if (s.components.length) {
    lines.push('## Components', '');
    for (const c of s.components)
      lines.push(
        `- ${c.name}: ${c.description}${c.variants?.length ? ` Variants: ${c.variants.join(', ')}.` : ''}`,
      );
    lines.push('');
  }
  if (s.rules.length) {
    lines.push('## Rules', '');
    for (const r of s.rules) lines.push(`- ${r}`);
    lines.push('');
  }
  lines.push(
    '## Source',
    '',
    `Full tokens, live preview and other formats: ${systemUrl(s.slug)}`,
    'Keep the credit line above when you share this file.',
    '',
  );
  return lines.join('\n');
}

function toCursorRules(s: DesignSystem): string {
  const lines = [
    `# ${creditLine(s)}`,
    '',
    `You are building UI with the ${s.name} design system. Follow it on every screen.`,
    '',
    s.prompt.trim(),
    '',
    'Tokens:',
    ...tokenSummary(s),
    '',
  ];
  if (s.components.length) {
    lines.push('Components:');
    for (const c of s.components) lines.push(`- ${c.name}: ${c.description}`);
    lines.push('');
  }
  if (s.rules.length) {
    lines.push('Rules:');
    for (const r of s.rules) lines.push(`- ${r}`);
    lines.push('');
  }
  lines.push(`Source: ${systemUrl(s.slug)}`, '');
  return lines.join('\n');
}
