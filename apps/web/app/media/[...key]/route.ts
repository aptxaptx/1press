import { readFile } from 'node:fs/promises';
import { resolveMediaPath, mediaContentType } from '@/lib/media';

/** Serves captured images from ./storage when R2 is not configured (D-05). */
export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const { key } = await ctx.params;
  const file = resolveMediaPath(key);
  if (!file) return new Response('Not found', { status: 404 });
  try {
    const body = await readFile(file);
    return new Response(body, {
      headers: {
        'content-type': mediaContentType(file),
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
