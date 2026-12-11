/**
 * /api/press/dna/[domain]: Taste DNA for the waiting page and the browser extension.
 * GET returns the status and, once a capture has finished, the card. POST queues a missing,
 * stale or failed card (same guards as the page) and answers 202 while it is being captured.
 */
import { getBuiltinTaste } from '@1press/taste/press/index';
import { dnaCard, ensureDna, getDna, isFresh, type DnaRow } from '@/lib/press/dna';
import { normalizeDomain } from '@/lib/press/validate';

const noStore = { 'Cache-Control': 'no-store' };
const label = (id: string) => getBuiltinTaste(id)?.label;

function body(row: DnaRow) {
  return {
    domain: row.domain,
    status: row.status,
    fresh: isFresh(row),
    error: row.error,
    card: dnaCard(row, label),
  };
}

export async function GET(_req: Request, ctx: { params: Promise<{ domain: string }> }) {
  const check = normalizeDomain((await ctx.params).domain);
  if (!check.ok) return Response.json({ error: 'domain' }, { status: 400 });
  const row = await getDna(check.domain);
  if (!row) return Response.json({ error: 'not_found' }, { status: 404, headers: noStore });
  return Response.json(body(row), { headers: noStore });
}

export async function POST(_req: Request, ctx: { params: Promise<{ domain: string }> }) {
  const check = normalizeDomain((await ctx.params).domain);
  if (!check.ok) return Response.json({ error: 'domain' }, { status: 400 });
  const row = await ensureDna(check.domain);
  if (!row) return Response.json({ error: 'busy' }, { status: 429, headers: noStore });
  const ready = row.status === 'done' && isFresh(row);
  return Response.json(ready ? body(row) : { ...body(row), status: 'queued' }, {
    status: ready ? 200 : 202,
    headers: noStore,
  });
}
