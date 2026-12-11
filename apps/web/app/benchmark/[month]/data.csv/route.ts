/** Raw votes for a closed month, so anyone can reproduce the leaderboard. */
import { getMonth, monthCsv } from '@/lib/benchmark/store';

export async function GET(_req: Request, ctx: { params: Promise<{ month: string }> }) {
  const { month } = await ctx.params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response('Not found', { status: 404 });
  const m = await getMonth(month);
  const csv = m ? await monthCsv(m) : null;
  if (!csv) return new Response('Not found', { status: 404 });
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="1press-benchmark-${month}.csv"`,
      'cache-control': 'public, max-age=3600',
    },
  });
}
