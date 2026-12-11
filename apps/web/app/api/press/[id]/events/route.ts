/**
 * GET /api/press/[id]/events: Server-Sent Events with the press status. Polls the row every
 * 400 ms, sends a `status` event on every change, closes on done or failed, and after 60 s
 * (EventSource then reconnects on its own).
 */
import { getPressStatus } from '@/lib/press/store';
import { getViewer } from '@/lib/press/viewer';

const POLL_MS = 400;
const MAX_MS = 60_000;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const viewer = await getViewer();
  const first = await getPressStatus(id, viewer);
  if (!first) return new Response('Not found', { status: 404 });

  const encoder = new TextEncoder();
  const started = Date.now();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let last = '';
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener('abort', close);
      controller.enqueue(encoder.encode('retry: 1000\n\n'));
      let row: typeof first | null = first;
      while (!closed) {
        if (!row) {
          controller.enqueue(encoder.encode('event: gone\ndata: {}\n\n'));
          break;
        }
        const payload = JSON.stringify(row);
        if (payload !== last) {
          last = payload;
          controller.enqueue(encoder.encode(`event: status\ndata: ${payload}\n\n`));
        }
        if (row.status === 'done' || row.status === 'failed') break;
        if (Date.now() - started > MAX_MS) break;
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (closed) break;
        try {
          row = await getPressStatus(id, viewer);
        } catch {
          break;
        }
      }
      close();
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
