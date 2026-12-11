/** GET /api/press/dna/[domain]: Taste DNA status for the waiting page. */
import { getDna, isFresh } from '@/lib/press/dna';
import { normalizeDomain } from '@/lib/press/validate';

export async function GET(_req: Request, ctx: { params: Promise<{ domain: string }> }) {
  const { domain } = await ctx.params;
  const check = normalizeDomain(domain);
  if (!check.ok) return Response.json({ error: 'domain' }, { status: 400 });
  const row = await getDna(check.domain);
  if (!row) return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json(
    { domain: row.domain, status: row.status, fresh: isFresh(row), error: row.error },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
