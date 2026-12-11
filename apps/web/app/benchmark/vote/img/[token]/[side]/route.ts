/** Serves one side of a blind pair by token, so image URLs never reveal the run or model. */
import { mediaUrlToRelative, readMedia } from '@/lib/press/storage';
import { runImage } from '@/lib/benchmark/store';
import { openPair } from '@/lib/benchmark/token';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string; side: string }> },
) {
  const { token, side } = await ctx.params;
  const claims = openPair(token);
  if (!claims || (side !== 'left' && side !== 'right'))
    return new Response('Not found', { status: 404 });
  const url = await runImage(side === 'left' ? claims.l : claims.r, claims.m);
  const data = await readMedia(mediaUrlToRelative(url));
  if (!data) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'private, max-age=3600',
      'x-robots-tag': 'noindex',
    },
  });
}
