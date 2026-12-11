import type { LogoTokens } from './types';

/** One logo concept: a monochrome SVG that paints with currentColor only. */
export interface LogoConcept extends LogoTokens {
  id: string;
}

export interface LogoOptions {
  /** Only return these concept ids, in this order. */
  only?: string[];
}

export const MAX_LOGO_NAME = 32;

/** System font stacks, so logos render without loading web fonts. */
export const LOGO_FONTS = {
  serif: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman', serif",
  grotesque: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace",
  rounded:
    "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'Varela Round', system-ui, sans-serif",
} as const;

type FontKey = keyof typeof LOGO_FONTS;

/** Average glyph advance as a share of font size, per stack; used to size the viewBox. */
const ADVANCE: Record<FontKey, number> = { serif: 0.56, grotesque: 0.58, mono: 0.62, rounded: 0.6 };

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Trim, collapse whitespace, drop control characters and cap at 32 characters. */
export function cleanLogoName(name: string): string {
  const flat = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(flat).slice(0, MAX_LOGO_NAME).join('').trim();
}

function initials(name: string): [string, string] {
  const words = name.split(/[\s\-_.]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const first = Array.from(words[0] ?? name)[0] ?? '';
  const second =
    words.length > 1
      ? (Array.from(words[1] ?? '')[0] ?? '')
      : (Array.from(words[0] ?? '')[1] ?? '');
  return [first.toUpperCase(), second.toUpperCase()];
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

function svg(w: number, h: number, body: string, label: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(w)} ${r1(h)}" width="${r1(w)}" height="${r1(h)}" fill="currentColor" role="img" aria-label="${escapeXml(label)}">${body}</svg>`;
}

interface WordmarkSpec {
  font: FontKey;
  weight: number;
  /** Letter spacing in em. */
  tracking: number;
  transform?: 'lower' | 'upper';
  size?: number;
}

function wordmark(
  name: string,
  spec: WordmarkSpec,
  suffix = '',
): { body: string; w: number; h: number; textW: number } {
  const text =
    spec.transform === 'lower'
      ? name.toLowerCase()
      : spec.transform === 'upper'
        ? name.toUpperCase()
        : name;
  const size = spec.size ?? 48;
  const chars = Array.from(text).length;
  const caps = spec.transform === 'upper' ? 1.12 : 1;
  const textW =
    chars * size * ADVANCE[spec.font] * caps + Math.max(0, chars - 1) * spec.tracking * size;
  const pad = size * 0.25;
  const h = size * 1.5;
  const body =
    `<text x="${r1(pad)}" y="${r1(h * 0.68)}" font-family="${escapeXml(LOGO_FONTS[spec.font])}" font-size="${size}" ` +
    `font-weight="${spec.weight}" letter-spacing="${r1(spec.tracking * size)}">${escapeXml(text)}</text>${suffix}`;
  return { body, w: textW + pad * 2, h, textW };
}

type Builder = (name: string) => { style: string; svg: string };

const BUILDERS: Record<string, Builder> = {
  'wordmark-serif': (name) => {
    const m = wordmark(name, { font: 'serif', weight: 500, tracking: -0.01 });
    return { style: 'Serif wordmark', svg: svg(m.w, m.h, m.body, name) };
  },
  'wordmark-grotesque': (name) => {
    const m = wordmark(name, { font: 'grotesque', weight: 700, tracking: -0.03 });
    return { style: 'Bold grotesque wordmark', svg: svg(m.w, m.h, m.body, name) };
  },
  'wordmark-mono': (name) => {
    const m = wordmark(name, { font: 'mono', weight: 500, tracking: 0, transform: 'lower' });
    return { style: 'Monospace wordmark', svg: svg(m.w, m.h, m.body, name) };
  },
  'wordmark-rounded': (name) => {
    const m = wordmark(name, { font: 'rounded', weight: 600, tracking: -0.01, transform: 'lower' });
    return { style: 'Rounded wordmark', svg: svg(m.w, m.h, m.body, name) };
  },
  'wordmark-spaced': (name) => {
    const m = wordmark(name, {
      font: 'grotesque',
      weight: 500,
      tracking: 0.2,
      transform: 'upper',
      size: 36,
    });
    return { style: 'Spaced capitals wordmark', svg: svg(m.w, m.h, m.body, name) };
  },
  'wordmark-dot': (name) => {
    const size = 48;
    const base = wordmark(name, {
      font: 'grotesque',
      weight: 600,
      tracking: -0.02,
      transform: 'lower',
      size,
    });
    const cx = size * 0.25 + base.textW + size * 0.16;
    const dot = `<circle cx="${r1(cx)}" cy="${r1(base.h * 0.68 - size * 0.08)}" r="${r1(size * 0.08)}"/>`;
    return {
      style: 'Wordmark with dot accent',
      svg: svg(base.w + size * 0.3, base.h, base.body + dot, name),
    };
  },
  'monogram-circle': (name) => {
    const [a] = initials(name);
    const body =
      `<circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" stroke-width="3"/>` +
      `<text x="32" y="32" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(LOGO_FONTS.serif)}" font-size="32" font-weight="500">${escapeXml(a)}</text>`;
    return { style: 'Monogram in a circle', svg: svg(64, 64, body, name) };
  },
  'monogram-square': (name) => {
    const [a] = initials(name);
    const body =
      `<rect x="2.5" y="2.5" width="59" height="59" rx="14" fill="none" stroke="currentColor" stroke-width="3"/>` +
      `<text x="32" y="32" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(LOGO_FONTS.grotesque)}" font-size="32" font-weight="700">${escapeXml(a)}</text>`;
    return { style: 'Monogram in a rounded square', svg: svg(64, 64, body, name) };
  },
  'initial-tile': (name) => {
    const [a] = initials(name);
    const id = `op-tile-${a.charCodeAt(0)}`;
    const body =
      `<mask id="${id}"><rect width="64" height="64" fill="white"/>` +
      `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(LOGO_FONTS.grotesque)}" font-size="36" font-weight="700" fill="black">${escapeXml(a)}</text></mask>` +
      `<rect x="2" y="2" width="60" height="60" rx="16" mask="url(#${id})"/>`;
    return { style: 'Knocked-out initial on a tile', svg: svg(64, 64, body, name) };
  },
  'monogram-stacked': (name) => {
    const [a, b] = initials(name);
    const font = escapeXml(LOGO_FONTS.grotesque);
    const body =
      `<text x="32" y="20" text-anchor="middle" dominant-baseline="central" font-family="${font}" font-size="26" font-weight="700">${escapeXml(a)}</text>` +
      `<line x1="16" y1="32" x2="48" y2="32" stroke="currentColor" stroke-width="2"/>` +
      `<text x="32" y="45" text-anchor="middle" dominant-baseline="central" font-family="${font}" font-size="26" font-weight="700">${escapeXml(b || a)}</text>`;
    return { style: 'Stacked two-letter mark', svg: svg(64, 64, body, name) };
  },
};

export const LOGO_CONCEPT_IDS = Object.keys(BUILDERS);

/**
 * Monochrome logo starters from a name: six wordmarks and four simple marks. Everything paints
 * with currentColor and uses system font stacks. An empty name returns [].
 */
export function generateLogos(name: string, opts: LogoOptions = {}): LogoConcept[] {
  const clean = cleanLogoName(name);
  if (!clean || !/[\p{L}\p{N}]/u.test(clean)) return [];
  const ids = opts.only ? opts.only.filter((id) => id in BUILDERS) : LOGO_CONCEPT_IDS;
  return ids.map((id) => {
    const out = BUILDERS[id]!(clean);
    return { id, name: clean, style: out.style, svg: out.svg };
  });
}

/**
 * Lightweight safety and shape check: one root <svg> with the SVG namespace and a viewBox,
 * balanced tags, no script or foreignObject, no on* handlers, no external or javascript links,
 * and no raw '<' or stray '&' in text.
 */
export function isValidSvg(svgText: string): boolean {
  const s = svgText.trim();
  if (!s.startsWith('<svg') || !s.endsWith('</svg>')) return false;
  const root = /^<svg\b([^>]*)>/.exec(s);
  if (!root) return false;
  const rootAttrs = root[1] ?? '';
  if (!/\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(rootAttrs)) return false;
  if (!/\sviewBox="[\d.\s,-]+"/.test(rootAttrs)) return false;
  if (/<\s*(script|foreignObject|iframe|object|embed)\b/i.test(s)) return false;
  if (/javascript:|data:text\/html/i.test(s)) return false;
  for (const m of s.matchAll(/\s(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) {
    if (!(m[1] ?? '').startsWith('#')) return false;
  }
  if (/url\(\s*['"]?(?!#)/i.test(s)) return false;

  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
  let i = 0;
  let closedRoot = false;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const text = s.slice(i, lt === -1 ? s.length : lt);
    if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(text)) return false;
    if (text.trim() && stack.length === 0) return false;
    if (lt === -1) break;
    if (closedRoot) return false;
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end === -1) return false;
      i = end + 3;
      continue;
    }
    tag.lastIndex = lt;
    const m = tag.exec(s);
    if (!m) return false;
    const [, close, nameRaw, attrs, selfClose] = m;
    const name = nameRaw ?? '';
    for (const a of (attrs ?? '').matchAll(/([\w:.-]+)\s*=\s*(?:"[^"]*"|'[^']*')/g)) {
      if (/^on/i.test(a[1] ?? '')) return false;
    }
    if (close) {
      if (stack.pop() !== name) return false;
      if (stack.length === 0) closedRoot = true;
    } else if (!selfClose) {
      if (stack.length === 0 && name !== 'svg') return false;
      stack.push(name);
    } else if (stack.length === 0) {
      return false;
    }
    i = tag.lastIndex;
  }
  return stack.length === 0 && closedRoot;
}

export function logoPrompt(tokens: LogoTokens): string {
  return [
    `Use this monochrome logo for ${tokens.name} (${tokens.style.toLowerCase()}). Inline it as SVG; it paints with currentColor, so set its color with CSS: ink on light surfaces, near-white on dark, never a gradient.`,
    `Keep clear space around it of at least half its height, show it no smaller than 20px tall, and do not stretch, outline or add effects.`,
    `It uses system font stacks; to lock the shape, open it in a vector editor and convert the text to outlines before shipping.`,
    `Logo SVG:`,
    tokens.svg,
  ].join('\n');
}
