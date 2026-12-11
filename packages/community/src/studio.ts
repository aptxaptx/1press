/**
 * Creator studio (CLAUDE.md section 15, P6-04). Pure helpers: read an uploaded screenshot's size,
 * decode PNGs to pick a palette, guess tokens and tags a creator then edits, and validate a draft
 * before it goes to review.
 *
 * Token and tag extraction here is a deterministic stand-in for the Explorer's analysis
 * (section 21): PNG palettes are measured from real pixels; JPEG, WebP and URL drafts get a palette
 * derived from a hash and are marked `mock: true` so the studio says so.
 */
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'gif';

export interface ImageInfo {
  format: ImageFormat;
  width: number;
  height: number;
}

export const STUDIO_MAX_BYTES = 8 * 1024 * 1024;
export const STUDIO_MAX_SIDE = 20_000;

export const IMAGE_EXT: Record<ImageFormat, string> = {
  png: '.png',
  jpeg: '.jpg',
  webp: '.webp',
  gif: '.gif',
};

/** Format and pixel size from the file header, or null when it is not a supported image. */
export function imageInfo(buf: Uint8Array): ImageInfo | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) {
    if (b.toString('ascii', 12, 16) !== 'IHDR') return null;
    return sized('png', b.readUInt32BE(16), b.readUInt32BE(20));
  }
  if (b.length >= 10 && b.toString('ascii', 0, 4) === 'GIF8') {
    return sized('gif', b.readUInt16LE(6), b.readUInt16LE(8));
  }
  if (
    b.length >= 30 &&
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return sized('webp', 1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3));
    if (chunk === 'VP8 ')
      return sized('webp', b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
    if (chunk === 'VP8L' && b[20] === 0x2f) {
      const bits = b.readUInt32LE(21);
      return sized('webp', (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        i += 2;
        continue;
      }
      const len = b.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) return sized('jpeg', b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
      i += 2 + len;
    }
  }
  return null;
}

function sized(format: ImageFormat, width: number, height: number): ImageInfo | null {
  if (!(width > 0 && height > 0 && width <= STUDIO_MAX_SIDE && height <= STUDIO_MAX_SIDE))
    return null;
  return { format, width, height };
}

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8Array;
}

/**
 * Decode a non-interlaced 8-bit PNG (grey, RGB, palette, grey+alpha, RGBA) to RGBA. Returns null
 * for anything else; callers then fall back to a mock palette.
 */
export function decodePng(buf: Uint8Array): Pixels | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const info = imageInfo(b);
  if (!info || info.format !== 'png') return null;
  const { width, height } = info;
  if (width * height > 40_000_000) return null;
  const depth = b[24];
  const type = b[25];
  const interlace = b[28];
  if (depth !== 8 || interlace !== 0) return null;
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type ?? -1];
  if (!channels) return null;
  const idat: Buffer[] = [];
  let plte: Buffer | null = null;
  let trns: Buffer | null = null;
  for (let i = 8; i + 8 <= b.length;) {
    const len = b.readUInt32BE(i);
    const name = b.toString('ascii', i + 4, i + 8);
    const body = b.subarray(i + 8, i + 8 + len);
    if (name === 'IDAT') idat.push(body);
    else if (name === 'PLTE') plte = body;
    else if (name === 'tRNS') trns = body;
    else if (name === 'IEND') break;
    i += 12 + len;
  }
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idat));
  } catch {
    return null;
  }
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) return null;
  const out = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = new Uint8Array(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels]! : 0;
      const up = prev[x]!;
      const c = x >= channels ? prev[x - channels]! : 0;
      const v = line[x]!;
      let r: number;
      switch (filter) {
        case 0:
          r = v;
          break;
        case 1:
          r = v + a;
          break;
        case 2:
          r = v + up;
          break;
        case 3:
          r = v + ((a + up) >> 1);
          break;
        case 4: {
          const p = a + up - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - up);
          const pc = Math.abs(p - c);
          r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
          break;
        }
        default:
          return null;
      }
      cur[x] = r & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const s = x * channels;
      if (type === 0) {
        out[o] = out[o + 1] = out[o + 2] = cur[s]!;
        out[o + 3] = 255;
      } else if (type === 2) {
        out[o] = cur[s]!;
        out[o + 1] = cur[s + 1]!;
        out[o + 2] = cur[s + 2]!;
        out[o + 3] = 255;
      } else if (type === 3) {
        const idx = cur[s]!;
        if (!plte || idx * 3 + 2 >= plte.length) return null;
        out[o] = plte[idx * 3]!;
        out[o + 1] = plte[idx * 3 + 1]!;
        out[o + 2] = plte[idx * 3 + 2]!;
        out[o + 3] = trns && idx < trns.length ? trns[idx]! : 255;
      } else if (type === 4) {
        out[o] = out[o + 1] = out[o + 2] = cur[s]!;
        out[o + 3] = cur[s + 1]!;
      } else {
        out[o] = cur[s]!;
        out[o + 1] = cur[s + 1]!;
        out[o + 2] = cur[s + 2]!;
        out[o + 3] = cur[s + 3]!;
      }
    }
    prev = cur;
  }
  return { width, height, data: out };
}

export interface Swatch {
  hex: string;
  /** Share of sampled pixels, 0 to 1. */
  share: number;
}

const hex2 = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
export const toHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

export function fromHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** WCAG relative luminance, 0 to 1. */
export function luminance(hex: string): number {
  const [r, g, b] = fromHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** HSL saturation, 0 to 1. */
export function saturation(hex: string): number {
  const [r, g, b] = fromHex(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return 0;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

function distance(a: string, b: string): number {
  const [r1, g1, b1] = fromHex(a);
  const [r2, g2, b2] = fromHex(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/**
 * The most common colors of an image: sample up to ~20,000 opaque pixels on a grid, bucket them
 * at 5 bits per channel, average each bucket, then keep distinct colors (at least 12 apart, so a canvas and a slightly different surface both survive).
 */
export function extractPalette(px: Pixels, max = 6): Swatch[] {
  const total = px.width * px.height;
  const step = Math.max(1, Math.floor(Math.sqrt(total / 20_000)));
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let sampled = 0;
  for (let y = 0; y < px.height; y += step) {
    for (let x = 0; x < px.width; x += step) {
      const o = (y * px.width + x) * 4;
      if (px.data[o + 3]! < 128) continue;
      const r = px.data[o]!;
      const g = px.data[o + 1]!;
      const b = px.data[o + 2]!;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const k = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      k.n += 1;
      k.r += r;
      k.g += g;
      k.b += b;
      buckets.set(key, k);
      sampled += 1;
    }
  }
  if (sampled === 0) return [];
  const sorted = [...buckets.entries()]
    .map(([key, k]) => ({ key, n: k.n, hex: toHex(k.r / k.n, k.g / k.n, k.b / k.n) }))
    .sort((a, b) => b.n - a.n || a.key - b.key);
  const out: Swatch[] = [];
  for (const c of sorted) {
    const near = out.find((s) => distance(s.hex, c.hex) < 12);
    if (near) {
      near.share += c.n / sampled;
      continue;
    }
    if (out.length < max) out.push({ hex: c.hex, share: c.n / sampled });
  }
  return out
    .map((s) => ({ hex: s.hex, share: Math.round(s.share * 1000) / 1000 }))
    .sort((a, b) => b.share - a.share);
}

/** A deterministic stand-in palette for images we cannot decode and for URL drafts. */
export function mockPalette(seed: string): Swatch[] {
  const h = createHash('sha256').update(seed).digest();
  const hue = (h[0]! / 255) * 360;
  const dark = h[1]! % 4 === 0;
  const hsl = (hh: number, s: number, l: number) => {
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => {
      const k = (n + hh / 30) % 12;
      return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return toHex(f(0), f(8), f(4));
  };
  return [
    { hex: dark ? hsl(hue, 0.25, 0.09) : hsl(hue, 0.3, 0.97), share: 0.62 },
    { hex: dark ? hsl(hue, 0.2, 0.14) : '#ffffff', share: 0.2 },
    { hex: dark ? hsl(hue, 0.15, 0.92) : hsl(hue, 0.35, 0.16), share: 0.1 },
    { hex: hsl(hue, 0.7, dark ? 0.66 : 0.5), share: 0.05 },
    { hex: dark ? hsl(hue, 0.12, 0.62) : hsl(hue, 0.12, 0.42), share: 0.03 },
  ];
}

export interface StudioTokens {
  colors: Record<string, string>;
  palette: Swatch[];
  theme: 'light' | 'dark';
  /** True when the palette is a stand-in, not measured from pixels. */
  mock: boolean;
}

/**
 * Name the palette: canvas is the most common color, ink the color with the best contrast on it,
 * accent the most saturated remaining color with at least 3:1 contrast if one exists.
 */
export function tokensFromPalette(palette: readonly Swatch[], mock: boolean): StudioTokens {
  const list = palette.length ? palette : mockPalette('empty');
  const canvas = list[0]!.hex;
  const rest = list.slice(1);
  const ink =
    [...rest].sort((a, b) => contrast(b.hex, canvas) - contrast(a.hex, canvas))[0]?.hex ??
    (luminance(canvas) > 0.4 ? '#1c1b3a' : '#eeedf9');
  const candidates = rest.filter((s) => s.hex !== ink);
  const accent =
    [...candidates]
      .filter((s) => isVivid(s.hex))
      .sort((a, b) => saturation(b.hex) - saturation(a.hex))[0]?.hex ?? null;
  const surface = candidates.find((s) => s.hex !== accent && contrast(s.hex, canvas) < 1.5)?.hex;
  const muted = candidates.find(
    (s) => s.hex !== accent && s.hex !== surface && contrast(s.hex, canvas) >= 2,
  )?.hex;
  const colors: Record<string, string> = { canvas, ink };
  if (surface) colors.surface = surface;
  if (muted) colors.muted = muted;
  if (accent) colors.accent = accent;
  return {
    colors,
    palette: list.map((s) => ({ ...s })),
    theme: luminance(canvas) < 0.2 ? 'dark' : 'light',
    mock,
  };
}

/** Screen types offered in the studio when the taxonomy table is empty (section 10). */
export const STUDIO_SCREEN_TYPES = [
  'pricing-page',
  'onboarding',
  'sign-up',
  'sign-in',
  'dashboard',
  'settings',
  'checkout',
  'landing-page',
  'profile',
  'empty-state',
  'search',
  'chat',
  'paywall',
  'feed',
  'detail-page',
  'table',
  'form',
  'navigation',
  'error-page',
  'notifications',
] as const;

const TYPE_WORDS: [RegExp, string][] = [
  [/pric|plan|tier/, 'pricing-page'],
  [/onboard|welcome|getting-?started/, 'onboarding'],
  [/sign-?up|register|create-?account/, 'sign-up'],
  [/sign-?in|log-?in|auth/, 'sign-in'],
  [/dash|overview|analytics|home/, 'dashboard'],
  [/setting|preference|account/, 'settings'],
  [/checkout|cart|payment|billing/, 'checkout'],
  [/landing|hero|marketing/, 'landing-page'],
  [/profile|user/, 'profile'],
  [/empty/, 'empty-state'],
  [/search|results/, 'search'],
  [/chat|message|inbox/, 'chat'],
  [/paywall|upgrade/, 'paywall'],
  [/feed|timeline/, 'feed'],
  [/404|error/, 'error-page'],
  [/notif/, 'notifications'],
];

const ELEMENT_WORDS: [RegExp, string][] = [
  [/toggle|switch/, 'toggle'],
  [/table|grid/, 'table'],
  [/modal|dialog/, 'modal'],
  [/tab/, 'tabs'],
  [/sidebar|nav/, 'sidebar'],
  [/form|input|field/, 'form'],
  [/card/, 'card'],
  [/chart|graph/, 'chart'],
  [/toast/, 'toast'],
];

/** A color that reads as a hue, not a tinted neutral: saturated and mid-lightness. */
function isVivid(hex: string): boolean {
  const [r, g, b] = fromHex(hex).map((v) => v / 255) as [number, number, number];
  const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
  return saturation(hex) > 0.3 && l > 0.25 && l < 0.85;
}

export interface StudioTags {
  screenType: string | null;
  uiElements: string[];
  styles: string[];
  colors: string[];
}

/** Guess tags from the file name or URL path plus the palette. Creators edit every value. */
export function guessTags(hint: string, tokens: StudioTokens): StudioTags {
  const words = hint.toLowerCase().replace(/[_\s.]+/g, '-');
  const screenType = TYPE_WORDS.find(([re]) => re.test(words))?.[1] ?? null;
  const uiElements = ELEMENT_WORDS.filter(([re]) => re.test(words)).map(([, el]) => el);
  const styles = [tokens.theme === 'dark' ? 'dark' : 'light'];
  if (tokens.palette.filter((s) => isVivid(s.hex)).length <= 1) styles.push('minimal');
  return {
    screenType,
    uiElements,
    styles,
    colors: tokens.palette.slice(0, 5).map((s) => s.hex),
  };
}

/** Lowercase, dash-separated slug from a title (max 60 characters before the suffix). */
export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/g, '') || 'pattern'
  );
}

/** Tag lists from a comma-separated field: lowercase slugs, unique, at most `max`. */
export function parseTagList(raw: string, max = 12): string[] {
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const t = part
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export interface WhyPoint {
  title: string;
  body: string;
  principle?: string;
}

export interface StudioDraft {
  title: string;
  summary?: string;
  screenType: string | null;
  why: WhyPoint[];
  prompt: string;
  colors: Record<string, string>;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Problems that block "Submit for review". Saving a draft only needs a title. */
export function submissionErrors(d: StudioDraft): string[] {
  const errors: string[] = [];
  if (d.title.trim().length < 3) errors.push('Give the pattern a title of at least 3 characters.');
  if (!d.screenType) errors.push('Choose a screen type.');
  const why = d.why.filter((w) => w.title.trim() || w.body.trim());
  if (why.length < 3 || why.length > 5) errors.push('Write 3 to 5 why points.');
  if (why.some((w) => !w.title.trim() || !w.body.trim()))
    errors.push('Each why point needs a short title and a sentence.');
  if (d.prompt.trim().length < 40) errors.push('Write a prompt of at least 40 characters.');
  if (Object.values(d.colors).some((c) => !HEX.test(c)))
    errors.push('Colors must be 6-digit hex values like #5b45e0.');
  return errors;
}

/** Clean why points from a form: trimmed, empty rows dropped, at most 5, principle slugged. */
export function cleanWhy(rows: readonly WhyPoint[]): WhyPoint[] {
  return rows
    .map((w) => ({
      title: w.title.trim().slice(0, 80),
      body: w.body.trim().slice(0, 400),
      ...(w.principle && w.principle.trim() ? { principle: slugify(w.principle) } : {}),
    }))
    .filter((w) => w.title || w.body)
    .slice(0, 5);
}

/** Pattern statuses as creators read them. */
export const STUDIO_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  review: 'In review',
  changes_requested: 'Changes requested',
  published: 'Published',
  rejected: 'Rejected',
};

/** Statuses a creator may still edit (RLS: patterns_creator_update). */
export function canEditPattern(status: string): boolean {
  return status !== 'published' && status !== 'review';
}
