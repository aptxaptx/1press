/**
 * Screenshot storage: WebP original (q85), WebP thumbnails at fixed widths (never upscaled)
 * and a tiny blurred WebP data URL for placeholders (D-21).
 */
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { StoredImage, Theme, Viewport } from '../types';
import type { Storage } from '../storage';

export const THUMB_WIDTHS = [320, 640, 1280] as const;
const WEBP_QUALITY = 85;

/**
 * Folder hash for one capture of one page: sha256(finalUrl | UTC day), 16 hex chars.
 * Deterministic within a day, so a retried job overwrites the same keys; a recrawl on another
 * day gets new keys and the old images stay for app history.
 */
export function captureHash(finalUrl: string, capturedAt: Date | string = new Date()): string {
  const day = new Date(capturedAt).toISOString().slice(0, 10);
  return createHash('sha256').update(`${finalUrl}|${day}`).digest('hex').slice(0, 16);
}

/** `screens/<appSlug>/<hash>/<viewport>-<theme>-<kind>` (no extension). */
export function screenKeyBase(
  appSlug: string,
  hash: string,
  viewport: Viewport,
  theme: Theme,
  kind: 'full' | 'view',
): string {
  const slug =
    appSlug
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'app';
  return `screens/${slug}/${hash}/${viewport}-${theme}-${kind}`;
}

/** 16px-wide blurred WebP as a data URL. */
export async function blurDataUrl(input: Buffer): Promise<string> {
  const buf = await sharp(input).resize({ width: 16 }).blur(1).webp({ quality: 40 }).toBuffer();
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

/**
 * Stores a PNG (or any sharp-readable image) as `<keyBase>.webp` plus `<keyBase>-<w>.webp`
 * thumbnails. A thumbnail width at or above the source width points at the original instead
 * of writing an upscaled copy, so every StoredImage has all three thumb keys.
 */
export async function storeImage(
  png: Buffer,
  keyBase: string,
  store: Storage,
): Promise<StoredImage> {
  const original = sharp(png);
  const meta = await original.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const webp = await original.clone().webp({ quality: WEBP_QUALITY }).toBuffer();
  const key = `${keyBase}.webp`;
  const url = await store.put(key, webp, 'image/webp');

  const thumbs: Record<number, string> = {};
  for (const w of THUMB_WIDTHS) {
    if (w >= width) {
      thumbs[w] = url;
      continue;
    }
    const t = await sharp(png)
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
    thumbs[w] = await store.put(`${keyBase}-${w}.webp`, t, 'image/webp');
  }

  return {
    key,
    url,
    width,
    height,
    bytes: webp.length,
    thumbs,
    blurDataUrl: await blurDataUrl(png),
  };
}
