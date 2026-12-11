import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { Sql } from '@1press/db';
import type { PageSample } from '@1press/taste';
import { EmbeddingUnavailableError, embedImage, toPgVector } from '../analyze/embeddings';
import type { Storage } from '../storage';
import type { OutlineNode } from '../types';

/**
 * Element crops (P4-05, section 10): single components cut from a screen by their DOM boxes,
 * tagged with a UI element slug, embedded and searchable on their own.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CropCandidate {
  elementType: string;
  /** CSS px relative to the document. */
  box: Box;
}

/** Map a CSS-px box to image pixels, padded, clamped to the image, and rounded. Null if too small. */
export function toImageBox(
  box: Box,
  scale: number,
  image: { width: number; height: number },
  pad = 8,
): Box | null {
  const x = Math.max(0, Math.floor((box.x - pad) * scale));
  const y = Math.max(0, Math.floor((box.y - pad) * scale));
  const right = Math.min(image.width, Math.ceil((box.x + box.w + pad) * scale));
  const bottom = Math.min(image.height, Math.ceil((box.y + box.h + pad) * scale));
  const w = right - x;
  const h = bottom - y;
  if (w < 48 || h < 24) return null;
  return { x, y, w, h };
}

const TAG_TYPES: Record<string, string> = {
  nav: 'navbar',
  footer: 'footer',
  form: 'form',
  table: 'table',
  aside: 'sidebar',
  dialog: 'modal',
};
const ROLE_TYPES: Record<string, string> = {
  navigation: 'navbar',
  contentinfo: 'footer',
  tablist: 'tabs',
  dialog: 'modal',
  search: 'search-field',
  table: 'table',
  form: 'form',
};
const PRICE = /([$€£]\s?\d+|\d+\s?[$€£]|\bfree\b)/i;

/** Own text plus descendants' text: the outline keeps only each node's own text. */
export function deepText(n: OutlineNode): string {
  return [n.text, ...n.children.map(deepText)].filter(Boolean).join(' ');
}

function walk(n: OutlineNode, out: OutlineNode[] = []): OutlineNode[] {
  out.push(n);
  for (const c of n.children) walk(c, out);
  return out;
}

/**
 * Pick component boxes from the outline. One crop per type except plan cards (up to 4),
 * skipping boxes that cover most of the page or overlap a crop already taken.
 */
export function findCrops(
  outline: OutlineNode,
  sample: PageSample,
  opts: { maxPerType?: number } = {},
): CropCandidate[] {
  const pageW = sample.viewport.width;
  const out: CropCandidate[] = [];
  const counts = new Map<string, number>();
  const take = (elementType: string, box: Box, limit = opts.maxPerType ?? 1) => {
    if (box.w < 80 || box.h < 32) return;
    if (box.w * box.h > pageW * 2400 * 0.9) return;
    if ((counts.get(elementType) ?? 0) >= limit) return;
    if (out.some((c) => overlap(c.box, box) > 0.6)) return;
    counts.set(elementType, (counts.get(elementType) ?? 0) + 1);
    out.push({ elementType, box });
  };

  const nodes = walk(outline);
  for (const n of nodes) {
    const t = TAG_TYPES[n.tag] ?? (n.role ? ROLE_TYPES[n.role] : undefined);
    if (t) take(t, n.box);
  }

  // Plan cards: 2 to 5 siblings of similar width, each with a price.
  for (const n of nodes) {
    const priced = n.children.filter(
      (c) => PRICE.test(deepText(c)) && c.box.w >= 160 && c.box.h >= 160 && c.box.w <= pageW * 0.5,
    );
    if (priced.length < 2 || priced.length > 5) continue;
    const w0 = priced[0]!.box.w;
    if (!priced.every((c) => Math.abs(c.box.w - w0) / w0 < 0.25)) continue;
    for (const c of priced) take('plan-card', c.box, 4);
    break;
  }
  return out;
}

export function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(a.w * a.h, b.w * b.h);
}

export interface CropResult {
  elementType: string;
  bbox: Box;
  url: string;
}

/** Cut, store, embed and insert crops for one screen. Returns what was stored. */
export async function cropScreen(
  sql: Sql,
  args: {
    screenId: string;
    image: Buffer;
    keyBase: string;
    outline: OutlineNode;
    sample: PageSample;
    storage: Storage;
  },
): Promise<CropResult[]> {
  const meta = await sharp(args.image).metadata();
  const img = { width: meta.width ?? 0, height: meta.height ?? 0 };
  const scale = img.width / args.sample.viewport.width;
  const results: CropResult[] = [];
  await sql`delete from public.element_crops where screen_id = ${args.screenId}`;
  for (const c of findCrops(args.outline, args.sample)) {
    const box = toImageBox(c.box, scale, img);
    if (!box) continue;
    const buf = await sharp(args.image)
      .extract({ left: box.x, top: box.y, width: box.w, height: box.h })
      .webp({ quality: 85 })
      .toBuffer();
    const id = createHash('sha1')
      .update(`${c.elementType}:${box.x},${box.y},${box.w},${box.h}`)
      .digest('hex')
      .slice(0, 10);
    const url = await args.storage.put(
      `${args.keyBase}/crop-${c.elementType}-${id}.webp`,
      buf,
      'image/webp',
    );
    let emb: string | null = null;
    try {
      emb = toPgVector(await embedImage(buf));
    } catch (e) {
      if (!(e instanceof EmbeddingUnavailableError)) throw e;
    }
    await sql`insert into public.element_crops (screen_id, element_type, bbox, image_url, embedding)
      values (${args.screenId}, ${c.elementType}, ${sql.json(box as never)}, ${url}, ${emb}::vector)`;
    results.push({ elementType: c.elementType, bbox: box, url });
  }
  return results;
}
