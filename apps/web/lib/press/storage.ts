/**
 * Press media on local disk (D-05), mirroring apps/workers/src/press/storage.ts: files live in
 * `<repo root>/storage/` (or STORAGE_DIR) and are served at `/press/media/<relative path>`.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

let cachedRoot: string | null = null;

export function repoRoot(): string {
  if (cachedRoot) return cachedRoot;
  let dir = process.cwd();
  for (;;) {
    if (existsSync(path.join(/* turbopackIgnore: true */ dir, 'pnpm-workspace.yaml'))) return (cachedRoot = dir);
    const up = path.dirname(dir);
    if (up === dir) return (cachedRoot = process.cwd());
    dir = up;
  }
}

export function storageDir(): string {
  return process.env.STORAGE_DIR || path.join(/* turbopackIgnore: true */ repoRoot(), 'storage');
}

/** A safe relative path inside storage, or null for absolute paths, `..` or odd characters. */
export function safeRelative(rel: string): string | null {
  if (!rel || rel.includes('\0') || rel.includes('\\')) return null;
  const norm = path.posix.normalize(rel).replace(/^\/+/, '');
  if (!norm || norm === '.' || norm.split('/').some((p) => p === '..' || p.startsWith('.')))
    return null;
  if (!/^[a-zA-Z0-9._/-]+$/.test(norm)) return null;
  return norm;
}

export function storagePath(rel: string): string | null {
  const safe = safeRelative(rel);
  if (!safe) return null;
  const root = path.resolve(/* turbopackIgnore: true */ storageDir());
  const full = path.resolve(/* turbopackIgnore: true */ root, safe);
  return full.startsWith(root + path.sep) ? full : null;
}

const MEDIA_PREFIX = '/press/media/';

/** Map a `/press/media/...` URL written by the worker back to its storage path. */
export function mediaUrlToRelative(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(MEDIA_PREFIX)) return null;
  return safeRelative(url.slice(MEDIA_PREFIX.length));
}

export async function readMedia(rel: string | null): Promise<Buffer | null> {
  if (!rel) return null;
  const file = storagePath(rel);
  if (!file) return null;
  try {
    return await readFile(/* turbopackIgnore: true */ file);
  } catch {
    return null;
  }
}

/** Read a JPEG or PNG from storage as a data URL (for share cards; satori cannot read WebP). */
export async function mediaDataUrl(rel: string | null): Promise<string | null> {
  const buf = await readMedia(rel);
  if (!buf) return null;
  const type = rel?.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${type};base64,${buf.toString('base64')}`;
}

export async function putMedia(rel: string, data: Uint8Array): Promise<string> {
  const file = storagePath(rel);
  if (!file) throw new Error(`storage: unsafe path ${rel}`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return `${MEDIA_PREFIX}${safeRelative(rel)}`;
}

export const CONTENT_TYPES: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  html: 'text/html; charset=utf-8',
  json: 'application/json',
  mp4: 'video/mp4',
};

/** Thumbnail path next to a full image: before.webp -> before-thumb.jpg. */
export function thumbOf(rel: string | null): string | null {
  if (!rel) return null;
  return rel.replace(/\.(webp|png|jpe?g)$/, '-thumb.jpg');
}
