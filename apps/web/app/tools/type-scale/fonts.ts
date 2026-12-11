import type { FontPair } from '@1press/tools/typescale';

/**
 * Font loading for the type scale preview.
 *
 * The site self-hosts only Fraunces, Bricolage Grotesque and JetBrains Mono (apps/web/lib/fonts.ts),
 * so those map to the site's CSS variables. Every other family in FONT_PAIRS is loaded from the
 * Google Fonts CSS API, lazily and only on this page, only once the visitor picks that pair. That
 * keeps every other page free of third-party font requests and the first load of this page within
 * the section 31 budget. display=swap shows the fallback stack until the font arrives.
 */

const SELF_HOSTED: Record<string, string> = {
  Fraunces: 'var(--font-head)',
  'Bricolage Grotesque': 'var(--font-body)',
  'JetBrains Mono': 'var(--font-mono)',
};

const SERIF = /serif|fraunces|newsreader|playfair/i;
const MONO = /mono|code/i;

function fallbackFor(family: string): string {
  if (MONO.test(family)) return "ui-monospace, 'SFMono-Regular', Menlo, monospace";
  if (SERIF.test(family) && !/sans/i.test(family)) return "'Iowan Old Style', Georgia, serif";
  return 'ui-sans-serif, system-ui, sans-serif';
}

/** A CSS font-family value for a family name, with a sensible fallback stack. */
export function fontStack(family: string): string {
  return SELF_HOSTED[family] ?? `'${family}', ${fallbackFor(family)}`;
}

/** Weights a family really ships; asking the API for a missing weight fails the whole request. */
const BODY_WEIGHTS: Record<string, string> = { Lato: '400;700' };

function googleHref(family: string, weights: string): string {
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${weights}&display=swap`;
}

/** Google Fonts stylesheet URLs for the families of a pair that the site does not self-host. One per family, so one failure cannot block the others. */
export function googleFontHrefs(pair: FontPair): string[] {
  const wanted: [string, string][] = [
    [pair.head, String(pair.headWeight)],
    [pair.body, BODY_WEIGHTS[pair.body] ?? '400;600'],
    [pair.mono, '400'],
  ];
  const byFamily = new Map<string, Set<string>>();
  for (const [family, weights] of wanted) {
    if (SELF_HOSTED[family]) continue;
    const set = byFamily.get(family) ?? new Set<string>();
    weights.split(';').forEach((w) => set.add(w));
    byFamily.set(family, set);
  }
  return [...byFamily].map(([family, set]) =>
    googleHref(
      family,
      [...set].sort((a, b) => Number(a) - Number(b)).join(';'),
    ),
  );
}

/** Inject each stylesheet once; links stay for the life of the page so switching back is instant. */
export function ensureStylesheets(hrefs: string[]): void {
  for (const href of hrefs) {
    if (document.head.querySelector(`link[data-type-preview="${CSS.escape(href)}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.typePreview = href;
    document.head.appendChild(link);
  }
}
