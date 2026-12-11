import type { IconTokens } from './types';

export type IconSetId = IconTokens['set'];

/** One icon in packages/tools/data/icons-<set>.json (built by scripts/build-icons.ts). */
export interface IconEntry {
  /** Name, kebab-case, as in the source package. */
  n: string;
  /** Search tags. */
  t: string[];
  /** Inner SVG markup without the outer <svg>; paint attributes live on the root. */
  s: string;
  /** viewBox of the source icon. */
  v: string;
}

export interface IconSetMeta {
  id: IconSetId;
  label: string;
  license: 'ISC' | 'MIT';
  url: string;
  /** The npm package an AI tool should import in a React project. */
  npm: string;
  /** Module path for named imports. */
  importFrom: string;
  /** Default stroke width in viewBox units; null when the set is fill-based. */
  defaultStroke: number | null;
  /**
   * Stroke-based sets take a stroke width. Phosphor regular is drawn as filled outlines, so a
   * stroke control does not apply; its weights (thin, light, regular, bold) do that job instead.
   */
  strokeBased: boolean;
  /** Export name for a kebab-case icon name. */
  componentName: (name: string) => string;
}

const pascal = (name: string): string =>
  name
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');

export const ICON_SETS: Record<IconSetId, IconSetMeta> = {
  lucide: {
    id: 'lucide',
    label: 'Lucide',
    license: 'ISC',
    url: 'https://lucide.dev',
    npm: 'lucide-react',
    importFrom: 'lucide-react',
    defaultStroke: 2,
    strokeBased: true,
    componentName: pascal,
  },
  phosphor: {
    id: 'phosphor',
    label: 'Phosphor',
    license: 'MIT',
    url: 'https://phosphoricons.com',
    npm: '@phosphor-icons/react',
    importFrom: '@phosphor-icons/react',
    defaultStroke: null,
    strokeBased: false,
    componentName: (n) => `${pascal(n)}Icon`,
  },
  heroicons: {
    id: 'heroicons',
    label: 'Heroicons',
    license: 'MIT',
    url: 'https://heroicons.com',
    npm: '@heroicons/react',
    importFrom: '@heroicons/react/24/outline',
    defaultStroke: 1.5,
    strokeBased: true,
    componentName: (n) => `${pascal(n)}Icon`,
  },
};

/** Lazy-load a set's data so pages only pay for the set they show. */
export async function loadIconSet(set: IconSetId): Promise<IconEntry[]> {
  let mod: unknown;
  if (set === 'lucide') mod = await import('../data/icons-lucide.json');
  else if (set === 'phosphor') mod = await import('../data/icons-phosphor.json');
  else mod = await import('../data/icons-heroicons.json');
  const m = mod as { default?: unknown };
  return (Array.isArray(m.default) ? m.default : mod) as IconEntry[];
}

function scoreEntry(e: IconEntry, words: string[], joined: string): number {
  if (e.n === joined) return 1000;
  if (e.n.startsWith(joined)) return 500;
  if (e.n.includes(joined)) return 300;
  // Word match: every word must hit a name part or a tag; scored below any name match.
  const parts = e.n.split('-');
  let total = 0;
  for (const w of words) {
    let best = 0;
    if (parts.includes(w)) best = 120;
    else if (e.n.includes(w)) best = 100;
    for (const t of e.t) {
      const tag = t.toLowerCase();
      if (tag === w) best = Math.max(best, 80);
      else if (tag.startsWith(w)) best = Math.max(best, 50);
      else if (tag.includes(w)) best = Math.max(best, 20);
    }
    if (best === 0) return 0;
    total += best;
  }
  return total / words.length;
}

/** Rank: exact name, then name prefix, then name contains, then tag matches. */
export function searchIcons(entries: IconEntry[], query: string, limit = 60): IconEntry[] {
  const words = query
    .toLowerCase()
    .trim()
    .split(/[\s\-_]+/)
    .filter(Boolean);
  if (words.length === 0) return entries.slice(0, limit);
  const joined = words.join('-');
  return entries
    .map((e) => ({ e, s: scoreEntry(e, words, joined) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.e.n.length - b.e.n.length || a.e.n.localeCompare(b.e.n))
    .slice(0, limit)
    .map((x) => x.e);
}

export interface RenderOptions {
  /** Width and height in px. Default 24. */
  size?: number;
  /** Stroke width in viewBox units (as lucide-react does). Ignored for fill-based sets. */
  stroke?: number;
  /** Any CSS color; default currentColor. */
  color?: string;
}

const SAFE_COLOR =
  /^(currentColor|#[0-9a-fA-F]{3,8}|[a-zA-Z]+|(rgb|rgba|hsl|hsla|oklch|oklab)\([\d\s.,%/-]+\)|var\(--[\w-]+\))$/;

/** A complete, standalone <svg> string for one icon. */
export function renderIconSvg(entry: IconEntry, set: IconSetId, opts: RenderOptions = {}): string {
  const meta = ICON_SETS[set];
  const size = opts.size && opts.size > 0 ? opts.size : 24;
  const color = opts.color && SAFE_COLOR.test(opts.color) ? opts.color : 'currentColor';
  const paint = meta.strokeBased
    ? `fill="none" stroke="${color}" stroke-width="${opts.stroke ?? meta.defaultStroke ?? 2}" stroke-linecap="round" stroke-linejoin="round"`
    : `fill="${color}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${entry.v}" ${paint} aria-hidden="true">${entry.s}</svg>`;
}

/** A prompt telling an AI tool which icon set, size, stroke and names to use. */
export function iconsPrompt(tokens: IconTokens): string {
  const meta = ICON_SETS[tokens.set];
  const names = tokens.icons.map((n) => `${n} (${meta.componentName(n)})`);
  const example = meta.componentName(
    tokens.icons[0] ?? (tokens.set === 'heroicons' ? 'home' : 'house'),
  );
  const lines = [`Use ${meta.label} icons for every icon. Never use emoji as icons.`];
  if (tokens.set === 'lucide') {
    lines.push(
      `Install ${meta.npm} and import named icons from '${meta.importFrom}', e.g. import { ${example} } from '${meta.importFrom}'.`,
      `Render at ${tokens.size}px with a ${tokens.stroke} stroke: <${example} size={${tokens.size}} strokeWidth={${tokens.stroke}} aria-hidden />.`,
    );
  } else if (tokens.set === 'phosphor') {
    lines.push(
      `Install ${meta.npm} and import named icons from '${meta.importFrom}', e.g. import { ${example} } from '${meta.importFrom}'.`,
      `Render at ${tokens.size}px in the regular weight: <${example} size={${tokens.size}} weight="regular" aria-hidden />. Phosphor is fill-based, so there is no stroke width; change weight (thin, light, regular, bold) instead.`,
    );
  } else {
    lines.push(
      `Install ${meta.npm} and import outline icons from '${meta.importFrom}', e.g. import { ${example} } from '${meta.importFrom}'.`,
      `Render at ${tokens.size}px: <${example} width={${tokens.size}} height={${tokens.size}} aria-hidden />. The stroke is ${tokens.stroke}; to change it set stroke-width on the svg with CSS.`,
    );
  }
  lines.push(
    `Icons inherit currentColor, sit at one size across the product, and buttons that only show an icon need an aria-label and a 44px target.`,
  );
  if (names.length) lines.push(`Use these icons: ${names.join(', ')}.`);
  lines.push(`Icons: ${meta.label} (${meta.license} license, ${meta.url}).`);
  return lines.join('\n');
}
