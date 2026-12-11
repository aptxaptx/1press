/**
 * Screenshot input (P2-05): a dropped image instead of a URL. Uploads are validated by magic
 * bytes, size and dimensions. Without a model key we read what pixels can tell (palette, light
 * or dark, accent count, a contrast estimate) and reprint honest placeholder content; with a
 * key, Claude vision reads the outline and marks. Either way the result has the same shape as a
 * URL press.
 */
import sharp from 'sharp';
import type { Sql } from '@1press/db';
import {
  contrastRatio,
  isNeutral,
  luminance,
  rgbToHsl,
  toHex,
  type RGBA,
} from '@1press/taste/color';
import type { OutlineSection, PressOutline } from '@1press/taste/press/index';
import type { StyleFeatures } from '@1press/taste/press/index';
import type { Mark, TasteResult } from '@1press/taste/sample';
import { callClaude, extractJson, MODELS } from './ai';
import { cleanText, clip, placeholderOutline } from './outline';

export const UPLOAD_LIMITS = { maxBytes: 8 * 1024 * 1024, maxSide: 8000, minSide: 64 };

export type ImageType = 'png' | 'jpeg' | 'webp';

export class UploadError extends Error {
  constructor(
    message: string,
    readonly reason: 'type' | 'size' | 'dimensions' | 'corrupt',
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

/** Detect the image type from its first bytes; the file name and claimed MIME type are ignored. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const b = bytes;
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  )
    return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (
    b.length >= 12 &&
    String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!) === 'RIFF' &&
    String.fromCharCode(b[8]!, b[9]!, b[10]!, b[11]!) === 'WEBP'
  )
    return 'webp';
  return null;
}

export const MIME: Record<ImageType, 'image/png' | 'image/jpeg' | 'image/webp'> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/** Synchronous checks (type and size) that the web upload route can run before storing. */
export function checkUploadBytes(bytes: Uint8Array): ImageType {
  if (bytes.length > UPLOAD_LIMITS.maxBytes)
    throw new UploadError('Screenshots can be up to 8 MB.', 'size');
  const type = detectImageType(bytes);
  if (!type) throw new UploadError('Drop a PNG, JPEG or WebP screenshot.', 'type');
  return type;
}

export async function validateUpload(
  bytes: Uint8Array,
): Promise<{ type: ImageType; width: number; height: number }> {
  const type = checkUploadBytes(bytes);
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(bytes, { limitInputPixels: false }).metadata();
  } catch {
    throw new UploadError('That image could not be read. Try another screenshot.', 'corrupt');
  }
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width > UPLOAD_LIMITS.maxSide || height > UPLOAD_LIMITS.maxSide)
    throw new UploadError('Screenshots can be up to 8000 pixels on each side.', 'dimensions');
  if (width < UPLOAD_LIMITS.minSide || height < UPLOAD_LIMITS.minSide)
    throw new UploadError('That image is too small to press.', 'dimensions');
  return { type, width, height };
}

export interface PaletteColor {
  hex: string;
  share: number;
}

export interface PixelAnalysis {
  width: number;
  height: number;
  theme: 'light' | 'dark';
  canvas: string;
  palette: PaletteColor[];
  accents: string[];
  /** Contrast between the canvas and the most common strong-contrast color (text proxy). */
  textContrast: number;
}

/** Dominant colors by quantizing a small copy of the image to 4 bits per channel. */
export async function analyzePixels(bytes: Uint8Array): Promise<PixelAnalysis> {
  const img = sharp(bytes).removeAlpha();
  const meta = await img.metadata();
  const { data, info } = await img
    .resize({ width: 160, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  const total = info.width * info.height;
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++;
    c.r += r;
    c.g += g;
    c.b += b;
    counts.set(key, c);
  }
  const buckets = [...counts.values()]
    .map((c) => ({
      rgba: {
        r: Math.round(c.r / c.n),
        g: Math.round(c.g / c.n),
        b: Math.round(c.b / c.n),
        a: 1,
      } as RGBA,
      share: c.n / total,
    }))
    .sort((a, b) => b.share - a.share);
  const canvasC = buckets[0]?.rgba ?? { r: 255, g: 255, b: 255, a: 1 };
  const palette = buckets
    .slice(0, 8)
    .map((b) => ({ hex: toHex(b.rgba), share: Number(b.share.toFixed(4)) }));
  // Accents: saturated colors covering at least 0.2% of the image, merged by hue.
  const accentHues: { hue: number; hex: string }[] = [];
  for (const b of buckets) {
    if (b.share < 0.002 || isNeutral(b.rgba, 0.25)) continue;
    const h = rgbToHsl(b.rgba).h;
    if (accentHues.every((a) => Math.min(Math.abs(a.hue - h), 360 - Math.abs(a.hue - h)) > 25))
      accentHues.push({ hue: h, hex: toHex(b.rgba) });
  }
  const textLike =
    buckets.find((b) => b.share >= 0.003 && contrastRatio(b.rgba, canvasC) >= 3) ??
    buckets
      .slice(1)
      .sort((a, b) => contrastRatio(b.rgba, canvasC) - contrastRatio(a.rgba, canvasC))[0];
  return {
    width: meta.width ?? info.width,
    height: meta.height ?? info.height,
    theme: luminance(canvasC) < 0.4 ? 'dark' : 'light',
    canvas: toHex(canvasC),
    palette,
    accents: accentHues.map((a) => a.hex),
    textContrast: textLike ? Number(contrastRatio(textLike.rgba, canvasC).toFixed(2)) : 1,
  };
}

/** The pixel-derivable subset of the taste rules. */
export function scorePixels(a: PixelAnalysis): TasteResult {
  const marks: Mark[] = [];
  const rules: Record<string, number> = {};
  rules.accent_count =
    a.accents.length <= 1
      ? 1
      : a.accents.length === 2
        ? 0.8
        : Math.max(0, 1 - (a.accents.length - 1) * 0.2);
  if (a.accents.length > 2) {
    marks.push({
      rule: 'color-count',
      severity: a.accents.length > 3 ? 'high' : 'medium',
      title: `${a.accents.length} accent colors compete`,
      detail: `The screenshot uses ${a.accents.length} distinct saturated hues (${a.accents.slice(0, 5).join(', ')}).`,
      fix: 'Keep one accent for primary actions and links; move the rest to neutrals.',
      learn: 'foundations/color',
      evidence: a.accents.slice(0, 5),
    });
  }
  rules.contrast =
    a.textContrast >= 7 ? 1 : a.textContrast >= 4.5 ? 0.85 : a.textContrast >= 3 ? 0.5 : 0.2;
  if (a.textContrast < 4.5) {
    marks.push({
      rule: 'contrast',
      severity: a.textContrast < 3 ? 'high' : 'medium',
      title: 'Text looks low in contrast',
      detail: `The strongest common text color reaches about ${a.textContrast}:1 against the ${a.canvas} background.`,
      fix: 'Darken body text (or lighten it on dark screens) until it reaches 4.5:1.',
      learn: 'foundations/color',
    });
  }
  const busy = a.palette.slice(0, 3).reduce((s, p) => s + p.share, 0);
  rules.restraint = busy >= 0.6 ? 1 : busy >= 0.4 ? 0.7 : 0.4;
  if (busy < 0.4) {
    marks.push({
      rule: 'restraint',
      severity: 'low',
      title: 'Busy surface',
      detail:
        'No small set of colors dominates the screen, which usually means gradients, photos or many fills.',
      fix: 'Use one canvas color and one surface color; let content, not fills, carry the page.',
      learn: 'foundations/hierarchy',
    });
  }
  const values = Object.values(rules);
  const score = Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 100);
  return { score, marks, rules };
}

export function pixelFeatures(a: PixelAnalysis): StyleFeatures {
  const canvas = hexToRgba(a.canvas);
  const accent = a.accents[0] ? hexToRgba(a.accents[0]) : null;
  const hsl = accent ? rgbToHsl(accent) : null;
  return {
    darkness: 1 - luminance(canvas),
    accentHue: hsl ? hsl.h : null,
    accentSat: hsl ? hsl.s : 0,
    radius: 8,
    density: 0.5,
    serif: 0,
  };
}

function hexToRgba(hex: string): RGBA {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
}

const KINDS: OutlineSection['kind'][] = [
  'hero',
  'features',
  'pricing',
  'list',
  'form',
  'quote',
  'cta',
  'content',
  'footer',
];
const SEVERITIES = ['high', 'medium', 'low'] as const;

/** Coerce model JSON into a safe PressOutline (text only, bounded lengths). */
export function normalizeOutline(raw: unknown, fallbackName = 'Your app'): PressOutline {
  const o = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === 'string' ? clip(cleanText(v), n) : '');
  const sections = (Array.isArray(o.sections) ? o.sections : []).slice(0, 12).map((s) => {
    const r = (s ?? {}) as Record<string, unknown>;
    const kind = KINDS.includes(r.kind as OutlineSection['kind'])
      ? (r.kind as OutlineSection['kind'])
      : 'content';
    return {
      kind,
      heading: str(r.heading, 120) || null,
      body: (Array.isArray(r.body) ? r.body : [])
        .map((b) => str(b, 280))
        .filter(Boolean)
        .slice(0, 3),
      items: (Array.isArray(r.items) ? r.items : [])
        .slice(0, 6)
        .map((it) => {
          const i = (it ?? {}) as Record<string, unknown>;
          const item: OutlineSection['items'][number] = {
            title: str(i.title, 80),
            body: str(i.body, 160),
          };
          const meta = str(i.meta, 40);
          if (meta) item.meta = meta;
          return item;
        })
        .filter((i) => i.title),
      actions: (Array.isArray(r.actions) ? r.actions : [])
        .slice(0, 3)
        .map((a) => {
          const x = (a ?? {}) as Record<string, unknown>;
          return { label: str(x.label, 40), primary: x.primary === true };
        })
        .filter((a) => a.label),
    } satisfies OutlineSection;
  });
  const outline: PressOutline = {
    name: str(o.name, 40) || fallbackName,
    nav: (Array.isArray(o.nav) ? o.nav : [])
      .map((n) => str(n, 30))
      .filter(Boolean)
      .slice(0, 7),
    sections,
  };
  if (outline.sections.length === 0) return placeholderOutline(outline.name);
  return outline;
}

export function normalizeMarks(raw: unknown): Mark[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 8).flatMap((m): Mark[] => {
    const r = (m ?? {}) as Record<string, unknown>;
    const s = (v: unknown, n: number) => (typeof v === 'string' ? clip(v.trim(), n) : '');
    const title = s(r.title, 120);
    if (!title) return [];
    const severity = SEVERITIES.includes(r.severity as Mark['severity'])
      ? (r.severity as Mark['severity'])
      : 'medium';
    return [
      {
        rule:
          s(r.rule, 40)
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-') || 'ai-review',
        severity,
        title,
        detail: s(r.detail, 400),
        fix: s(r.fix, 400),
        learn: /^[a-z0-9-]+\/[a-z0-9-]+$/.test(String(r.learn))
          ? String(r.learn)
          : 'foundations/hierarchy',
      },
    ];
  });
}

export interface ImageAnalysis {
  pixels: PixelAnalysis;
  result: TasteResult;
  outline: PressOutline;
  features: StyleFeatures;
  mode: 'ai' | 'rules';
  costCents: number;
}

const VISION_PROMPT = `Read this app screenshot. Reply with JSON only:
{"name": product name as text or "", "nav": [nav labels], "sections": [{"kind": one of hero|features|pricing|list|form|quote|cta|content|footer, "heading": string|null, "body": [short paragraphs], "items": [{"title","body","meta"}], "actions": [{"label","primary": boolean}]}], "marks": [{"rule": short-slug, "severity": "high"|"medium"|"low", "title", "detail", "fix", "learn": "track/slug" such as "foundations/hierarchy"}]}
Copy visible text exactly. Never describe logos or images. Marks judge hierarchy, composition, typography, color, copy and craft against: one primary action, about 4 type sizes, 2 weights, 1 accent, 4px grid, real content without hype or emoji, 4.5:1 contrast, 44px targets. At most 5 marks, most severe first.`;

const PENALTY: Record<Mark['severity'], number> = { high: 12, medium: 7, low: 3 };

export async function analyzeImage(
  bytes: Uint8Array,
  opts: { live: boolean; refId?: string; sql?: Sql },
): Promise<ImageAnalysis> {
  const type = checkUploadBytes(bytes);
  const pixels = await analyzePixels(bytes);
  const base = scorePixels(pixels);
  const features = pixelFeatures(pixels);
  if (opts.live) {
    try {
      // Vision input: at most 1568px on the long side keeps cost predictable.
      const scaled = await sharp(bytes)
        .resize({ width: 1440, height: 2400, fit: 'inside', withoutEnlargement: true })
        .toBuffer();
      const reply = await callClaude({
        feature: 'press_vision',
        model: MODELS.strong,
        effort: 'low',
        refId: opts.refId ?? null,
        sql: opts.sql,
        maxTokens: 8000,
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: MIME[type], data: scaled.toString('base64') },
          },
          { type: 'text', text: VISION_PROMPT },
        ],
      });
      const json = extractJson<Record<string, unknown>>(reply.text);
      const outline = normalizeOutline(json);
      const aiMarks = normalizeMarks(json.marks);
      const aiScore = Math.max(0, 100 - aiMarks.reduce((s, m) => s + PENALTY[m.severity], 0));
      const marks = [...aiMarks, ...base.marks];
      return {
        pixels,
        result: {
          score: Math.round(base.score * 0.4 + aiScore * 0.6),
          marks,
          rules: { ...base.rules, ai_review: aiScore / 100 },
        },
        outline,
        features,
        mode: 'ai',
        costCents: reply.costCents,
      };
    } catch (err) {
      console.error('[press] vision analysis failed, using pixel rules', err);
    }
  }
  return {
    pixels,
    result: base,
    outline: placeholderOutline(),
    features,
    mode: 'rules',
    costCents: 0,
  };
}

/** Before images for an upload press: WebP (max 1440 wide, 4000 tall) and a JPEG thumb. */
export async function uploadBeforeImages(
  bytes: Uint8Array,
): Promise<{ image: Buffer; width: number }> {
  const resized = await sharp(bytes)
    .resize({ width: 1440, withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const h = Math.min(resized.info.height, 4000);
  const image = await sharp(resized.data)
    .extract({ left: 0, top: 0, width: resized.info.width, height: h })
    .webp({ quality: 85 })
    .toBuffer();
  return { image, width: resized.info.width };
}
