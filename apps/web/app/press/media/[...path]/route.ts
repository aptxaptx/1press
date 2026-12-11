/** GET /press/media/<path>: press and Taste DNA files from local storage (D-05). */
import { readFile, stat } from 'node:fs/promises';
import { CONTENT_TYPES, storagePath } from '@/lib/press/storage';

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await ctx.params;
  const rel = parts.map((p) => decodeURIComponent(p)).join('/');
  // Uploads are private inputs; only the worker reads them.
  if (rel.startsWith('press/uploads/')) return new Response('Not found', { status: 404 });
  const file = storagePath(rel);
  const ext = rel.split('.').pop()?.toLowerCase() ?? '';
  const type = CONTENT_TYPES[ext];
  if (!file || !type) return new Response('Not found', { status: 404 });
  try {
    const info = await stat(file);
    if (!info.isFile()) return new Response('Not found', { status: 404 });
    const body = await readFile(file);
    const headers: Record<string, string> = {
      'Content-Type': type,
      'Content-Length': String(body.length),
      // Press files never change; Taste DNA images are replaced when a card is refreshed.
      'Cache-Control': rel.startsWith('dna/')
        ? 'public, max-age=3600'
        : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    };
    // Reprint HTML is shown sandboxed: no scripts, no same-origin access.
    if (ext === 'html')
      headers['Content-Security-Policy'] =
        "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";
    return new Response(new Uint8Array(body), { headers });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
