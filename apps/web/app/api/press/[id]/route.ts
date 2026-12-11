/** GET /api/press/[id]: status JSON, the polling fallback when EventSource is unavailable. */
import { getPressStatus } from '@/lib/press/store';
import { getViewer } from '@/lib/press/viewer';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const row = await getPressStatus(id, await getViewer());
  if (!row) return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json(row, { headers: { 'Cache-Control': 'no-store' } });
}
