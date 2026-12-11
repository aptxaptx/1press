import type { PatternTokens } from './prompt';

/**
 * The parts of a captured design system (app_versions.design_system, written by the Explorer)
 * that pattern tokens are derived from. Structural, so the web app and workers share one helper.
 */
export interface CapturedSystem {
  palette: { hex: string; role: string; share: number }[];
  fonts: { family: string; role: 'heading' | 'body' | 'mono'; share: number }[];
  typeScale: { size: number; count: number }[];
  spacing: { base: 4 | 8 | null; values: number[] };
  radius: number[];
  shadows: string[];
}

export const EMPTY_TOKENS: PatternTokens = {
  colors: {},
  fonts: { heading: 'system-ui, sans-serif', body: 'system-ui, sans-serif' },
  typeScale: [14, 16, 20, 28, 40],
  spacing: [4, 8, 12, 16, 24, 32],
  radius: [],
};

const quote = (f: string) => (/\s/.test(f) && !/^["']/.test(f) ? `"${f}"` : f);
const fontStack = (family: string | undefined, fallback: string) =>
  family ? `${quote(family)}, ${fallback}` : fallback;

/** Pattern tokens from an app version's captured design system. */
export function tokensFromSystem(ds: CapturedSystem | null | undefined): PatternTokens {
  if (!ds || !Array.isArray(ds.palette)) return EMPTY_TOKENS;
  const pick = (role: string) =>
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
    (ds.fonts ?? []).filter((f) => f.role === role).sort((a, b) => b.share - a.share)[0]?.family;
  const body = font('body');
  const mono = font('mono');
  // Most-used text sizes (under 20px) plus most-used heading sizes, about 6 in all.
  const byUse = [...(ds.typeScale ?? [])].sort((a, b) => b.count - a.count);
  const sizes = [
    ...byUse.filter((s) => s.size < 20).slice(0, 3),
    ...byUse.filter((s) => s.size >= 20).slice(0, 3),
  ]
    .map((s) => s.size)
    .sort((a, b) => a - b);
  // Spacing on the grid only: hairline values (1 to 3px) are borders, not spacing.
  const base = ds.spacing?.base ?? 4;
  const onGrid = [...new Set(ds.spacing?.values ?? [])].filter((v) => v >= 4 && v % 4 === 0);
  const spacing = onGrid.length
    ? onGrid.sort((a, b) => a - b).slice(0, 8)
    : [1, 2, 4, 6, 8, 12].map((m) => m * base);
  return {
    colors,
    fonts: {
      heading: fontStack(font('heading') ?? body, 'system-ui, sans-serif'),
      body: fontStack(body, 'system-ui, sans-serif'),
      ...(mono ? { mono: fontStack(mono, 'ui-monospace, monospace') } : {}),
    },
    typeScale: sizes.length ? sizes : EMPTY_TOKENS.typeScale,
    spacing,
    radius: [...new Set(ds.radius ?? [])].sort((a, b) => a - b).slice(0, 4),
    ...(ds.shadows?.[0] ? { shadow: ds.shadows[0] } : {}),
  };
}

/**
 * Why points typed by a curator, one per line as "Title: body", optionally ending in "#slug" to
 * link a /learn principle (default visual-hierarchy). Lines without a colon, or with an empty
 * side, are dropped. Returns at most 5.
 */
export function parseWhyLines(text: string): { title: string; body: string; principle: string }[] {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const i = line.indexOf(':');
      if (i < 0) return null;
      const title = line.slice(0, i).trim().slice(0, 80);
      let body = line.slice(i + 1).trim();
      let principle = 'visual-hierarchy';
      const tag = /\s#([a-z0-9-]{2,40})$/.exec(body);
      if (tag?.[1]) {
        principle = tag[1];
        body = body.slice(0, tag.index).trim();
      }
      body = body.slice(0, 400);
      return title && body ? { title, body, principle } : null;
    })
    .filter((w): w is { title: string; body: string; principle: string } => w !== null)
    .slice(0, 5);
}
