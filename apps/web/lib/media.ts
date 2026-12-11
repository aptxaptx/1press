import path from 'node:path';

// Local storage is a dev fallback for R2; keep it out of the server bundle's file tracing.
const ROOT = path.resolve(
  /*turbopackIgnore: true*/ process.env.STORAGE_DIR ??
    path.join(process.cwd(), '..', '..', 'storage'),
);
const TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.json': 'application/json',
};

/** Maps /media/<key> to a file under the storage root. Returns null for traversal or unknown types. */
export function resolveMediaPath(key: string[], root = ROOT): string | null {
  if (
    key.length === 0 ||
    key.some((p) => p === '' || p === '.' || p === '..' || p.includes('\\') || p.includes('\0'))
  )
    return null;
  // Private inputs (Press my app screenshot uploads, D-press-06) are never served publicly.
  if (key[0] === 'press' && key[1] === 'uploads') return null;
  const file = path.resolve(root, ...key);
  if (!file.startsWith(root + path.sep)) return null;
  if (!(path.extname(file).toLowerCase() in TYPES)) return null;
  return file;
}

export function mediaContentType(file: string): string {
  return TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/** Public URL for a storage key. Uses R2_PUBLIC_URL when R2 is live. */
export function mediaUrl(key: string): string {
  const base = process.env.R2_PUBLIC_URL;
  return base ? `${base.replace(/\/$/, '')}/${key}` : `/media/${key}`;
}

/**
 * Write bytes under a storage key and return its public URL. Local disk until R2 is wired (the
 * R2 upload replaces this body; callers keep the same contract).
 */
export async function writeMedia(key: string, bytes: Uint8Array): Promise<string> {
  const file = resolveMediaPath(key.split('/'));
  if (!file) throw new Error(`invalid media key ${key}`);
  const { mkdir, writeFile } = await import('node:fs/promises');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return mediaUrl(key);
}
