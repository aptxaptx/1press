/**
 * Local storage for press media (DECISIONS D-05): files live under `<repo root>/storage/` (or
 * STORAGE_DIR) and are served by the web app at `/press/media/<relative path>`. Switching to R2
 * changes only this file.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

let cachedRoot: string | null = null;

/** Walk up from this file (or cwd) to the folder holding pnpm-workspace.yaml. */
export function repoRoot(): string {
  if (cachedRoot) return cachedRoot;
  const starts = [path.dirname(new URL(import.meta.url).pathname), process.cwd()];
  for (const start of starts) {
    let dir = start;
    for (;;) {
      if (existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
        cachedRoot = dir;
        return dir;
      }
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  cachedRoot = process.cwd();
  return cachedRoot;
}

export function storageDir(): string {
  return process.env.STORAGE_DIR || path.join(repoRoot(), 'storage');
}

/** Reject absolute paths and `..` so callers can never write outside the storage folder. */
export function safeRelative(rel: string): string {
  const norm = path.posix.normalize(rel.replace(/\\/g, '/')).replace(/^\/+/, '');
  if (!norm || norm.startsWith('..') || norm.split('/').includes('..')) {
    throw new Error(`storage: unsafe path ${rel}`);
  }
  return norm;
}

export function storagePath(rel: string): string {
  return path.join(storageDir(), safeRelative(rel));
}

/** Public URL the web app serves the file at. */
export function publicUrl(rel: string): string {
  return `/press/media/${safeRelative(rel)}`;
}

export async function putFile(rel: string, data: Buffer | Uint8Array | string): Promise<string> {
  const file = storagePath(rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return publicUrl(rel);
}

export async function getFile(rel: string): Promise<Buffer> {
  return readFile(storagePath(rel));
}

export const pressPaths = (pressId: string) => ({
  before: `press/${pressId}/before.webp`,
  beforeMobile: `press/${pressId}/before-mobile.webp`,
  beforeThumb: `press/${pressId}/before-thumb.jpg`,
  after: `press/${pressId}/after.webp`,
  afterThumb: `press/${pressId}/after-thumb.jpg`,
});

export const dnaPaths = (domain: string) => ({
  home: `dna/${domain}/home.webp`,
  homeThumb: `dna/${domain}/home-thumb.jpg`,
});
