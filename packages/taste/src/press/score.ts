/**
 * Press scoring: taste-standard rules (CLAUDE.md sections 5 and 13) applied to a captured page.
 * Lane-local until main's taste rules v1 (P1-12) land; then this delegates to them.
 *
 * Every rule returns a sub-score in 0..1 and at most one mark. The page score is a weighted
 * average of the sub-scores, mapped to 0..100. Accessibility and hierarchy weigh the most.
 * Pure, deterministic and browser-safe.
 */
import {
  contrastRatio,
  extractColors,
  formatRatio,
  hue,
  isNeutral,
  nearestPassingColor,
  parseColor,
  requiredRatio,
  toHex,
  chroma,
  composite,
  type RGBA,
} from '../color';
import type { Mark, PageSample, Severity, StyleSample, TasteResult } from '../sample';

/** Rule weights. Accessibility (contrast, targets, focus) and hierarchy weigh the most. */
export const RULE_WEIGHTS: Readonly<Record<string, number>> = {
  contrast: 3,
  hierarchy: 2.5,
  targets: 2,
  focus: 2,
  primaryActions: 1.5,
  typeScale: 1.5,
  colors: 1.5,
  typefaces: 1,
  weights: 1,
  spacing: 1,
  alignment: 1,
  hype: 1,
  emoji: 1,
  aiDefault: 1,
  effects: 0.75,
  radius: 0.5,
  shadows: 0.5,
  eyebrow: 0.5,
};

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** 1 at or below `good`, 0 at or above `bad`, linear in between. */
function ramp(value: number, good: number, bad: number): number {
  if (value <= good) return 1;
  if (value >= bad) return 0;
  return 1 - (value - good) / (bad - good);
}

function severityFor(sub: number): Severity {
  if (sub < 0.4) return 'high';
  if (sub < 0.75) return 'medium';
  return 'low';
}

function maxSeverity(a: Severity, b: Severity): Severity {
  return SEVERITY_RANK[a] <= SEVERITY_RANK[b] ? a : b;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function quote(text: string, max = 40): string {
  const t = text.length > max ? `${text.slice(0, max - 1)}…` : text;
  return `"${t}"`;
}

function round(n: number, step = 1): number {
  return Math.round(n / step) * step;
}

/** Values sorted by frequency (desc), then value, as "value (count)" strings. */
function topCounts<K extends string | number>(
  counts: Map<K, number>,
  n: number,
  fmt: (k: K) => string,
): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, n)
    .map(([k, c]) => `${fmt(k)} (${c}x)`);
}

function inc<K>(m: Map<K, number>, k: K, by = 1): void {
  m.set(k, (m.get(k) ?? 0) + by);
}

const HEADING_RE = /^h[1-6]$/;
const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
  '-apple-system',
  'blinkmacsystemfont',
]);
const ICON_FONT_RE = /icon|awesome|material symbols|glyph|feather|ionicons/i;
const DEFAULT_FONT_RE =
  /^(inter|system-ui|-apple-system|blinkmacsystemfont|roboto|arial|helvetica|segoe ui|ui-sans-serif|sans-serif)$/;
const EMOJI_RE = /\p{Extended_Pictographic}/u;
/** Pictographic code points that are ordinary typography, not emoji icons. */
const NOT_EMOJI_RE = /[©®™←-⇿✓✔✖ℹ⌨⏏▪-◾]/gu;

const HYPE_RE =
  /\b(revolutionary|revolutioni[sz]e[sd]?|seamless(?:ly)?|supercharged?|unleash(?:es|ed)?|game[- ]chang(?:ing|er)|next[- ]level|cutting[- ]edge|world[- ]class|effortless(?:ly)?|10x|best[- ]in[- ]class|unparalleled|groundbreaking|disruptive|blazing(?:ly)?[- ]fast|lightning[- ]fast|state[- ]of[- ]the[- ]art|skyrocket(?:s|ing)?|turbocharge[sd]?|unlock(?:s)? the power)\b/gi;

const GENERIC_HERO_RE =
  /\b(all[- ]in[- ]one (?:platform|solution|workspace)|build (?:faster|better)|ship faster|supercharge your|take your .{1,30} to the next level|the future of|reimagined|transform (?:the way|how) you|powered by ai|ai[- ]powered|get started (?:for )?free|everything you need to)\b/i;

function primaryFamily(stack: string): string {
  for (const raw of stack.split(',')) {
    const f = raw
      .trim()
      .replace(/^["']|["']$/g, '')
      .toLowerCase();
    if (f) return f;
  }
  return '';
}

function hasEmoji(text: string): boolean {
  if (!text) return false;
  return EMOJI_RE.test(text.replace(NOT_EMOJI_RE, ''));
}

interface Ctx {
  sample: PageSample;
  els: StyleSample[];
  textEls: StyleSample[];
  color: (s: string) => RGBA | null;
}

interface RuleOutput {
  sub: number;
  mark?: Omit<Mark, 'rule' | 'learn'> & { learn?: string };
}

type Rule = { id: string; learn: string; run: (c: Ctx) => RuleOutput };

/* ---------------------------------------------------------------- typography */

function typeScale(c: Ctx): RuleOutput {
  const counts = new Map<number, number>();
  for (const e of c.textEls) if (e.fontSize > 0) inc(counts, round(e.fontSize, 0.5));
  // Ignore sizes used once on a page with lots of text: likely a one-off badge, not the scale.
  const min = c.textEls.length > 200 ? 2 : 1;
  const sizes = [...counts.entries()].filter(([, n]) => n >= min);
  const n = sizes.length;
  const sub = ramp(n, 6, 12);
  if (n <= 6) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many type sizes',
      detail: `${n} distinct font sizes; the standard is about 4.`,
      fix: 'Pick one modular scale of 4 to 6 sizes (for example 14, 16, 20, 28, 40) and map every text style to it.',
      evidence: topCounts(new Map(sizes), 5, (k) => `${k}px`),
    },
  };
}

function typefaces(c: Ctx): RuleOutput {
  const counts = new Map<string, number>();
  for (const e of c.textEls) {
    const f = primaryFamily(e.fontFamily);
    if (!f || GENERIC_FAMILIES.has(f) || ICON_FONT_RE.test(f)) continue;
    inc(counts, f);
  }
  const n = counts.size;
  const sub = ramp(n, 2, 5);
  if (n <= 2) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many typefaces',
      detail: `${n} font families; the standard is 2 at most, one for headings and one for text.`,
      fix: 'Keep one family for headings and one for body text. Use weight and size, not new fonts, for variety.',
      evidence: topCounts(counts, 5, (k) => k),
    },
  };
}

function weights(c: Ctx): RuleOutput {
  const counts = new Map<number, number>();
  for (const e of c.textEls) if (e.fontWeight > 0) inc(counts, round(e.fontWeight, 100));
  const n = counts.size;
  const sub = ramp(n, 3, 6);
  if (n <= 3) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many font weights',
      detail: `${n} font weights in use; the standard is about 2.`,
      fix: 'Use a regular weight for text and one heavier weight for headings and emphasis.',
      evidence: topCounts(counts, 5, (k) => String(k)),
    },
  };
}

/* ---------------------------------------------------------------- color */

function colors(c: Ctx): RuleOutput {
  // Bucket non-neutral colors into 30 degree hue families; count families with real use.
  const buckets = new Map<number, number>();
  const examples = new Map<number, string>();
  const add = (col: RGBA | null): void => {
    if (!col || col.a < 0.2 || isNeutral(col, 0.15)) return;
    const b = Math.floor(((hue(col) + 15) % 360) / 30);
    inc(buckets, b);
    if (!examples.has(b)) examples.set(b, toHex(col));
  };
  for (const e of c.els) {
    if (e.text) add(c.color(e.color));
    add(c.color(e.backgroundColor));
    if (e.backgroundImage && e.backgroundImage !== 'none')
      for (const g of extractColors(e.backgroundImage)) add(g);
  }
  const used = [...buckets.entries()].filter(([, n]) => n >= 2 || c.els.length < 50);
  const n = used.length;
  const sub = ramp(n, 3, 7);
  if (n <= 3) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many accent colors',
      detail: `${n} distinct hues besides neutrals; the standard is 1 accent plus status colors.`,
      fix: 'Keep one accent hue for actions and links. Reserve green, amber and red for status, and make the rest neutral.',
      evidence: used
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .slice(0, 5)
        .map(([b, cnt]) => `${examples.get(b) ?? ''} (${cnt}x)`),
    },
  };
}

/** The color behind an element's text: its own fill composited over what sits behind it. */
function backgroundOf(c: Ctx, e: StyleSample): RGBA | null {
  const behind = c.color(e.effectiveBackground);
  const own = c.color(e.backgroundColor);
  if (!own || own.a === 0) return behind;
  if (own.a >= 1 || !behind) return own;
  return composite(own, behind);
}

function contrast(c: Ctx): RuleOutput {
  let checked = 0;
  const fails: { e: StyleSample; ratio: number; need: number }[] = [];
  for (const e of c.textEls) {
    if (e.tag === 'img') continue;
    const fg = c.color(e.color);
    const bg = backgroundOf(c, e);
    if (!fg || !bg || fg.a === 0) continue;
    // Text on images or gradients cannot be judged from colors alone.
    if (e.backgroundImage && e.backgroundImage !== 'none') continue;
    checked++;
    const ratio = contrastRatio(fg, bg);
    const need = requiredRatio(e.fontSize, e.fontWeight);
    if (ratio + 1e-9 < need) fails.push({ e, ratio, need });
  }
  if (fails.length === 0 || checked === 0) return { sub: 1 };
  const share = fails.length / checked;
  const sub = Math.min(ramp(share, 0, 0.3), ramp(fails.length, 0, 25));
  let severity: Severity = 'low';
  if (share >= 0.1 || fails.length >= 5) severity = 'high';
  else if (fails.length >= 2) severity = 'medium';
  fails.sort((a, b) => a.ratio / a.need - b.ratio / b.need);
  const worst = fails[0]!;
  const fg = c.color(worst.e.color);
  const bg = backgroundOf(c, worst.e);
  const fixColor = fg && bg ? toHex(nearestPassingColor(fg, bg, worst.need)) : '#000000';
  const seen = new Set<string>();
  const evidence: string[] = [];
  for (const f of fails) {
    const key = `${f.e.color}|${f.e.backgroundColor}|${f.e.effectiveBackground}|${f.need}`;
    if (seen.has(key)) continue;
    seen.add(key);
    evidence.push(`${quote(f.e.text, 30)} ${formatRatio(f.ratio)}:1, needs ${f.need}:1`);
    if (evidence.length >= 5) break;
  }
  return {
    sub,
    mark: {
      severity,
      title: 'Text fails contrast',
      detail: `${plural(fails.length, 'text element')} of ${checked} fall below WCAG AA; the worst is ${formatRatio(worst.ratio)}:1.`,
      fix: `Raise text contrast to 4.5:1 (3:1 for large text). For the worst case, change ${fg ? toHex(fg) : worst.e.color} to ${fixColor} on ${bg ? toHex(bg) : worst.e.effectiveBackground}.`,
      evidence,
    },
  };
}

/* ---------------------------------------------------------------- AI default look */

function isPurpleGradient(bgImage: string): boolean {
  if (!/gradient\(/i.test(bgImage)) return false;
  const cols = extractColors(bgImage).filter((col) => col.a >= 0.3 && chroma(col) >= 0.3);
  if (cols.length === 0) return false;
  return cols.some((col) => {
    const h = hue(col);
    return h >= 230 && h <= 300;
  });
}

function aiDefault(c: Ctx): RuleOutput {
  const fam = new Map<string, number>();
  for (const e of c.textEls) inc(fam, primaryFamily(e.fontFamily), e.text.length);
  let bodyFamily = '';
  let best = -1;
  for (const [f, n] of fam)
    if (n > best || (n === best && f < bodyFamily)) [bodyFamily, best] = [f, n];
  const defaultFont = DEFAULT_FONT_RE.test(bodyFamily);
  const purple = c.els.some(
    (e) => e.backgroundImage !== 'none' && isPurpleGradient(e.backgroundImage),
  );
  const uiEmoji = c.els.some(
    (e) => (HEADING_RE.test(e.tag) || e.tag === 'button') && hasEmoji(e.text),
  );
  const heroText = [
    ...c.sample.headings.slice(0, 3).map((h) => h.text),
    ...c.els.filter((e) => e.box.y < c.sample.viewport.height && e.text).map((e) => e.text),
  ].join(' ');
  const genericHero = GENERIC_HERO_RE.test(heroText);
  const signals: string[] = [];
  if (defaultFont) signals.push(`default font (${bodyFamily})`);
  if (purple) signals.push('indigo or violet gradient');
  if (uiEmoji) signals.push('emoji in headings or buttons');
  if (genericHero) signals.push('generic hero copy');
  const n = signals.length;
  // Modest: a default font alone is fine; the look needs several signals together.
  const fires = n >= 3 || (purple && n >= 2 && (uiEmoji || genericHero));
  if (!fires) return { sub: 1 };
  const sub = n >= 4 ? 0.2 : 0.45;
  return {
    sub,
    mark: {
      severity: 'medium',
      title: 'Looks like a default AI template',
      detail: `${n} of 4 template signals found: ${signals.join(', ')}.`,
      fix: 'Replace the gradient with a flat surface, choose a typeface with character, drop the emoji and say plainly what the product does.',
      evidence: signals,
    },
  };
}

function emoji(c: Ctx): RuleOutput {
  const hits: StyleSample[] = [];
  for (const e of c.els) {
    const uiTag =
      HEADING_RE.test(e.tag) ||
      e.tag === 'button' ||
      e.tag === 'li' ||
      e.interactive ||
      e.role === 'button';
    if (uiTag && hasEmoji(e.text)) hits.push(e);
  }
  const n = hits.length;
  if (n === 0) return { sub: 1 };
  const sub = ramp(n, 0, 8);
  return {
    sub,
    mark: {
      severity: n >= 3 ? 'medium' : 'low',
      title: 'Emoji used as icons',
      detail: `${plural(n, 'heading, button or list item')} ${n === 1 ? 'uses' : 'use'} emoji as icons.`,
      fix: 'Swap emoji for one icon set (Lucide, Phosphor or Heroicons) at one size and stroke, or remove them.',
      evidence: hits.slice(0, 5).map((e) => `${e.tag} ${quote(e.text)}`),
    },
  };
}

/* ---------------------------------------------------------------- shape and depth */

function radius(c: Ctx): RuleOutput {
  const counts = new Map<string, number>();
  for (const e of c.els) {
    if (e.borderRadius <= 0) continue;
    const short = Math.min(e.box.w, e.box.h);
    const key =
      e.borderRadius >= 999 || (short > 0 && e.borderRadius >= short / 2)
        ? 'pill'
        : `${round(e.borderRadius)}px`;
    inc(counts, key);
  }
  const n = counts.size;
  const sub = ramp(n, 3, 7);
  if (n <= 3) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many corner radii',
      detail: `${n} different corner radii; the standard is about 3.`,
      fix: 'Use one radius for controls, one for cards and a pill for the primary action.',
      evidence: topCounts(counts, 5, (k) => k),
    },
  };
}

/** Split a computed box-shadow into layers (commas inside parentheses do not split). */
function shadowLayers(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function isHeavyShadow(value: string): boolean {
  for (const layer of shadowLayers(value)) {
    if (/\binset\b/.test(layer)) continue;
    const lengths = layer.replace(/(rgba?|hsla?)\([^)]*\)/g, '').match(/-?[\d.]+px/g) ?? [];
    const blur = lengths[2] ? parseFloat(lengths[2]) : 0;
    const col = extractColors(layer)[0];
    const alpha = col ? col.a : 1;
    if (blur >= 24 && alpha >= 0.15) return true;
    if (alpha >= 0.3 && blur >= 8) return true;
  }
  return false;
}

function shadows(c: Ctx): RuleOutput {
  const all = new Map<string, number>();
  const heavy = new Map<string, number>();
  for (const e of c.els) {
    const s = e.boxShadow?.trim();
    if (!s || s === 'none') continue;
    inc(all, s);
    if (isHeavyShadow(s)) inc(heavy, s);
  }
  const sub = Math.min(ramp(all.size, 3, 8), ramp(heavy.size, 1, 4));
  if (all.size <= 3 && heavy.size <= 1) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many shadows',
      detail: `${plural(all.size, 'distinct shadow')}, ${heavy.size} of them heavy; the standard is soft, low shadows on floating elements only.`,
      fix: 'Define 2 shadow tokens (raised and floating) and remove shadows from flat content like cards in a grid.',
      evidence: topCounts(heavy.size > 1 ? heavy : all, 3, (k) =>
        k.length > 60 ? `${k.slice(0, 59)}…` : k,
      ),
    },
  };
}

function effects(c: Ctx): RuleOutput {
  let gradients = 0;
  let blurs = 0;
  let textShadows = 0;
  const evidence: string[] = [];
  for (const e of c.els) {
    if (/gradient\(/i.test(e.backgroundImage)) {
      gradients++;
      if (evidence.length < 5) evidence.push(`${e.tag} gradient background`);
    }
    if (e.effects) {
      if (/(^|;)(filter|backdrop-filter):[^;]*blur\(/.test(e.effects)) {
        blurs++;
        if (evidence.length < 5) evidence.push(`${e.tag} blur filter`);
      }
      if (/(^|;)text-shadow:/.test(e.effects)) {
        textShadows++;
        if (evidence.length < 5)
          evidence.push(`${e.tag} text shadow${e.text ? ` on ${quote(e.text, 24)}` : ''}`);
      }
    }
  }
  const n = gradients + blurs + textShadows;
  const sub = ramp(n, 2, 12);
  if (n <= 2) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Decorative effects',
      detail: `${plural(gradients, 'gradient')}, ${plural(blurs, 'blur filter')} and ${plural(textShadows, 'text shadow')}.`,
      fix: 'Use flat surfaces and let content carry the page. Keep at most one effect, such as a blurred sticky header.',
      evidence,
    },
  };
}

/* ---------------------------------------------------------------- layout */

function spacing(c: Ctx): RuleOutput {
  let total = 0;
  let off = 0;
  const offCounts = new Map<number, number>();
  const check = (v: number): void => {
    const a = Math.abs(v);
    if (a <= 2 || a > 160) return; // hairlines and layout-scale values are out of scope
    total++;
    const r = Math.round(a);
    if (Math.abs(a - r) > 0.05 || r % 4 !== 0) {
      off++;
      inc(offCounts, round(a, 0.5));
    }
  };
  for (const e of c.els) {
    for (const p of e.padding) check(p);
    const [mt, mr, mb, ml] = e.margin;
    check(mt);
    check(mb);
    // Equal left and right margins are usually auto-centering, not spacing choices.
    if (!(mr === ml && mr > 16)) {
      check(mr);
      check(ml);
    }
    if (e.gap !== null) check(e.gap);
  }
  if (total === 0) return { sub: 1 };
  const share = off / total;
  const sub = ramp(share, 0.1, 0.5);
  if (share <= 0.1) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Spacing is off the 4px grid',
      detail: `${Math.round(share * 100)}% of spacing values (${off} of ${total}) are not multiples of 4px.`,
      fix: 'Snap padding, margin and gap to a 4px scale (4, 8, 12, 16, 24, 32, 48, 64) and use tokens, not ad hoc values.',
      evidence: topCounts(offCounts, 5, (k) => `${k}px`),
    },
  };
}

const TEXT_BLOCK_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'blockquote',
  'dd',
  'dt',
]);

function alignment(c: Ctx): RuleOutput {
  const minW = c.sample.viewport.width * 0.3;
  const counts = new Map<number, number>();
  for (const e of c.textEls) {
    if (!TEXT_BLOCK_TAGS.has(e.tag) || e.box.w < minW) continue;
    inc(counts, round(e.box.x, 8));
  }
  const lines = [...counts.entries()].filter(([, n]) => n >= 2);
  const n = lines.length;
  const sub = ramp(n, 3, 7);
  if (n <= 3) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Text blocks do not share edges',
      detail: `Main text starts at ${n} different left edges; aim for 1 to 3.`,
      fix: 'Put sections on one content column with a shared left edge, and align headings and body text to it.',
      evidence: topCounts(new Map(lines), 5, (k) => `x=${k}px`),
    },
  };
}

/* ---------------------------------------------------------------- copy and hierarchy */

function eyebrow(c: Ctx): RuleOutput {
  const hits: StyleSample[] = [];
  const els = c.els;
  for (let i = 0; i < els.length; i++) {
    const e = els[i]!;
    if (!e.text || e.text.length > 40 || e.fontSize > 14 || HEADING_RE.test(e.tag)) continue;
    const upper =
      e.textTransform === 'uppercase' || (/[A-Z]/.test(e.text) && e.text === e.text.toUpperCase());
    const tracked = (e.letterSpacing ?? 0) >= Math.max(0.5, e.fontSize * 0.04);
    if (!upper || !tracked) continue;
    for (let j = i + 1; j < Math.min(els.length, i + 5); j++) {
      const next = els[j]!;
      if (/^h[1-3]$/.test(next.tag)) {
        hits.push(e);
        break;
      }
    }
  }
  const n = hits.length;
  const sub = ramp(n, 2, 6);
  if (n <= 2) return { sub };
  return {
    sub,
    mark: {
      severity: severityFor(sub),
      title: 'Too many eyebrow labels',
      detail: `${n} small uppercase labels sit above headings; they add noise when every section has one.`,
      fix: 'Drop the eyebrows and let the headings speak. Keep one only where it adds real context.',
      evidence: hits.slice(0, 5).map((e) => quote(e.text)),
    },
  };
}

function hype(c: Ctx): RuleOutput {
  const counts = new Map<string, number>();
  const text = c.sample.text || c.els.map((e) => e.text).join(' ');
  for (const m of text.matchAll(HYPE_RE)) inc(counts, m[0].toLowerCase());
  let n = 0;
  for (const v of counts.values()) n += v;
  if (n === 0) return { sub: 1 };
  const sub = ramp(n, 0, 8);
  return {
    sub,
    mark: {
      severity: n >= 3 ? 'medium' : 'low',
      title: 'Hype words in the copy',
      detail: `${plural(n, 'hype word')} found; plain, specific claims read as more credible.`,
      fix: 'Replace each hype word with a concrete fact: what it does, for whom, and how fast or how much.',
      evidence: topCounts(counts, 5, (k) => `"${k}"`),
    },
  };
}

function hierarchy(c: Ctx): RuleOutput {
  const h1s = c.sample.headings.length
    ? c.sample.headings.filter((h) => h.level === 1).length
    : c.els.filter((e) => e.tag === 'h1').length;
  // Body size: the size carrying the most characters.
  const bySize = new Map<number, number>();
  let largest = 0;
  for (const e of c.textEls) {
    if (e.fontSize <= 0) continue;
    inc(bySize, round(e.fontSize, 0.5), e.text.length);
    if (e.fontSize > largest) largest = e.fontSize;
  }
  let body = 0;
  let bodyChars = -1;
  for (const [s, n] of bySize)
    if (n > bodyChars || (n === bodyChars && s < body)) [body, bodyChars] = [s, n];
  const ratio = body > 0 ? largest / body : 0;

  const issues: string[] = [];
  let sub = 1;
  let severity: Severity = 'low';
  if (h1s === 0) {
    sub *= 0.6;
    severity = maxSeverity(severity, 'medium');
    issues.push('the page has no h1');
  } else if (h1s > 1) {
    sub *= h1s > 2 ? 0.6 : 0.8;
    issues.push(`the page has ${h1s} h1 headings`);
  }
  if (body > 0 && ratio < 1.5) {
    sub *= ratio < 1.25 ? 0.4 : 0.65;
    severity = maxSeverity(severity, 'medium');
    issues.push(
      `the largest text is only ${ratio.toFixed(2)}x the body size (${largest}px vs ${body}px)`,
    );
  }
  if (issues.length === 0) return { sub };
  if (issues.length >= 2) severity = 'high';
  const fixes: string[] = [];
  if (h1s === 0) fixes.push('Add one h1 that names the page.');
  if (h1s > 1) fixes.push('Keep one h1 and demote the rest to h2.');
  if (body > 0 && ratio < 1.5)
    fixes.push(`Make the main heading at least ${Math.ceil(body * 2)}px so it clearly leads.`);
  return {
    sub,
    mark: {
      severity,
      title: 'Weak hierarchy',
      detail: `${issues.join('; ')}.`.replace(/^./, (s) => s.toUpperCase()),
      fix: fixes.join(' '),
      evidence: issues,
    },
  };
}

function primaryActions(c: Ctx): RuleOutput {
  const fold = c.sample.viewport.height;
  const seen = new Set<string>();
  const hits: StyleSample[] = [];
  for (const e of c.els) {
    if (!(e.interactive || e.role === 'button') || e.box.y >= fold) continue;
    if (e.box.w < 60 || e.box.h < 28) continue;
    const bg = c.color(e.backgroundColor);
    if (!bg || bg.a < 0.6 || chroma(bg) < 0.25) continue;
    const key = `${e.box.x},${e.box.y},${e.box.w},${e.box.h}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(e);
  }
  const n = hits.length;
  if (n <= 1) return { sub: 1 };
  const sub = ramp(n, 1, 5);
  return {
    sub,
    mark: {
      severity: n >= 3 ? 'medium' : 'low',
      title: 'More than one primary action',
      detail: `${n} filled accent buttons above the fold compete for the first click.`,
      fix: 'Keep one filled accent button above the fold. Make the others secondary: outlined, neutral or a text link.',
      evidence: hits.slice(0, 5).map((e) => `${e.tag} ${quote(e.text || '(no label)')}`),
    },
  };
}

function targets(c: Ctx): RuleOutput {
  // Paragraph-like boxes that hold inline links. WCAG exempts inline links in running text.
  const prose = c.els.filter(
    (e) =>
      (e.tag === 'p' || e.tag === 'li' || e.tag === 'td' || e.tag === 'dd') && e.text.length > 20,
  );
  const inProse = (e: StyleSample): boolean =>
    prose.some(
      (p) =>
        p !== e &&
        e.box.x >= p.box.x - 1 &&
        e.box.y >= p.box.y - 1 &&
        e.box.x + e.box.w <= p.box.x + p.box.w + 1 &&
        e.box.y + e.box.h <= p.box.y + p.box.h + 1,
    );
  let total = 0;
  const small: StyleSample[] = [];
  let tiny = 0;
  for (const e of c.els) {
    if (!e.interactive) continue;
    if (e.box.w <= 1 || e.box.h <= 1) continue; // visually hidden (skip links and the like)
    total++;
    const short = Math.min(e.box.w, e.box.h);
    if (short >= 44) continue;
    if (e.tag === 'a' && e.text && inProse(e)) continue;
    small.push(e);
    if (short < 24) tiny++;
  }
  if (total === 0 || small.length === 0) return { sub: 1 };
  const share = small.length / total;
  const tinyShare = tiny / total;
  const sub = Math.min(ramp(share, 0.15, 0.85), ramp(tinyShare, 0.05, 0.5));
  if (share <= 0.15 && tiny === 0) return { sub };
  return {
    sub,
    mark: {
      severity: tinyShare >= 0.25 ? 'high' : severityFor(sub),
      title: 'Touch targets are too small',
      detail: `${small.length} of ${total} interactive elements are under 44px; ${tiny} are under 24px.`,
      fix: 'Give buttons, links and inputs at least 44px of hit area with padding or a min-height, even when the visible part is smaller.',
      evidence: small
        .slice(0, 5)
        .map(
          (e) => `${e.tag} ${quote(e.text || e.role || '(no label)', 24)} ${e.box.w}x${e.box.h}`,
        ),
    },
  };
}

function focus(c: Ctx): RuleOutput {
  if (c.sample.focusVisible !== false) return { sub: 1 };
  return {
    sub: 0,
    mark: {
      severity: 'high',
      title: 'No visible focus',
      detail:
        'Tabbing through the page shows no focus style, so keyboard users cannot see where they are.',
      fix: 'Add a :focus-visible outline in the accent color (2px, with offset) to every interactive element.',
      evidence: ['focusVisible: false'],
    },
  };
}

/* ---------------------------------------------------------------- scoring */

const RULES: Rule[] = [
  { id: 'contrast', learn: 'foundations/contrast', run: contrast },
  { id: 'hierarchy', learn: 'foundations/hierarchy', run: hierarchy },
  { id: 'targets', learn: 'interaction/touch-targets', run: targets },
  { id: 'focus', learn: 'interaction/focus', run: focus },
  { id: 'primaryActions', learn: 'foundations/hierarchy', run: primaryActions },
  { id: 'typeScale', learn: 'foundations/type-scale', run: typeScale },
  { id: 'colors', learn: 'foundations/color', run: colors },
  { id: 'typefaces', learn: 'foundations/typography', run: typefaces },
  { id: 'weights', learn: 'foundations/typography', run: weights },
  { id: 'spacing', learn: 'foundations/spacing', run: spacing },
  { id: 'alignment', learn: 'foundations/grids', run: alignment },
  { id: 'hype', learn: 'principles/copy', run: hype },
  { id: 'emoji', learn: 'principles/restraint', run: emoji },
  { id: 'aiDefault', learn: 'principles/restraint', run: aiDefault },
  { id: 'effects', learn: 'principles/restraint', run: effects },
  { id: 'radius', learn: 'principles/restraint', run: radius },
  { id: 'shadows', learn: 'principles/restraint', run: shadows },
  { id: 'eyebrow', learn: 'foundations/hierarchy', run: eyebrow },
];

/** Sort marks: most severe first, then heavier rules, then rule id. */
export function sortMarks(marks: Mark[]): Mark[] {
  return [...marks].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      (RULE_WEIGHTS[b.rule] ?? 0) - (RULE_WEIGHTS[a.rule] ?? 0) ||
      (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0),
  );
}

/** Score a captured page against the taste standard. */
export function scorePage(sample: PageSample): TasteResult {
  const cache = new Map<string, RGBA | null>();
  const color = (s: string): RGBA | null => {
    let v = cache.get(s);
    if (v === undefined) {
      v = parseColor(s);
      cache.set(s, v);
    }
    return v;
  };
  const els = sample.elements ?? [];
  const ctx: Ctx = { sample, els, textEls: els.filter((e) => e.text.trim().length > 0), color };

  const rules: Record<string, number> = {};
  const marks: Mark[] = [];
  let weighted = 0;
  let totalWeight = 0;
  for (const rule of RULES) {
    const out = rule.run(ctx);
    const sub = Math.max(0, Math.min(1, out.sub));
    rules[rule.id] = Math.round(sub * 1000) / 1000;
    const w = RULE_WEIGHTS[rule.id] ?? 1;
    weighted += sub * w;
    totalWeight += w;
    if (out.mark) {
      const { learn, evidence, ...rest } = out.mark;
      marks.push({
        rule: rule.id,
        ...rest,
        learn: learn ?? rule.learn,
        ...(evidence && evidence.length ? { evidence: evidence.slice(0, 5) } : {}),
      });
    }
  }
  const avg = totalWeight > 0 ? weighted / totalWeight : 1;
  // Slightly convex so several problems pull the score down more than a straight average.
  const score = Math.round(100 * Math.pow(avg, 1.4));
  return { score: Math.max(0, Math.min(100, score)), marks: sortMarks(marks), rules };
}

/** The top marks shown on a press result: most severe first, one per rule, at most `n`. */
export function topMarks(result: TasteResult, n = 5): TasteResult['marks'] {
  const seen = new Set<string>();
  const out: Mark[] = [];
  for (const m of sortMarks(result.marks)) {
    if (seen.has(m.rule)) continue;
    seen.add(m.rule);
    out.push(m);
    if (out.length >= n) break;
  }
  return out;
}
