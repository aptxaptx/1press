/** GET /r/[id]/card/[x|linkedin|instagram]: share card PNG for a finished press (P2-08). */
import { cardResponse, isCardFormat, PressCard } from '@/lib/press/card';
import { resultView } from '@/lib/press/result';
import { mediaDataUrl } from '@/lib/press/storage';
import { getPress } from '@/lib/press/store';
import { getViewer } from '@/lib/press/viewer';

export async function GET(req: Request, ctx: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await ctx.params;
  if (!isCardFormat(format)) return new Response('Not found', { status: 404 });
  const row = await getPress(id, await getViewer());
  if (!row || row.status !== 'done') return new Response('Not found', { status: 404 });
  const view = await resultView(row);
  const [before, after] = await Promise.all([
    mediaDataUrl(view.beforeThumb),
    mediaDataUrl(view.afterThumb),
  ]);
  const download = new URL(req.url).searchParams.has('download')
    ? `1press-${view.subject.replace(/[^a-z0-9.-]+/gi, '-')}-${format}.png`
    : null;
  return cardResponse(
    <PressCard
      format={format}
      data={{
        subject: view.subject,
        tasteLabel: view.tasteLabel,
        inspiredBy: view.inspiredBy,
        score: row.score,
        before,
        after,
      }}
    />,
    format,
    // Private results are only visible to their owner, so never cache them in shared caches.
    { download, maxAge: row.public ? 86400 : 0 },
  );
}
