/** POST /api/press/[id]/pull: the visitor copied the prompt; log it as a pull (source copy). */
import { logPressPull } from '@/lib/press/pull';
import { getPress } from '@/lib/press/store';
import { getViewer } from '@/lib/press/viewer';
import { getVisitor } from '@/lib/press/visitor';

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const viewer = await getViewer();
  const press = await getPress(id, viewer);
  if (!press || press.status !== 'done')
    return Response.json({ error: 'not_found' }, { status: 404 });
  const visitor = await getVisitor({ create: true });
  await logPressPull({ pressId: press.id, userId: viewer.userId, visitorHash: visitor.cookieHash });
  return new Response(null, { status: 204 });
}
