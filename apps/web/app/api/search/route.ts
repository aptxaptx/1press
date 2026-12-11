import { NextResponse, type NextRequest } from 'next/server';
import { quickSearch } from '@/lib/library/quick';

/** Results as you type (Cmd+K). Rust service first, Postgres full-text when it is down. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? '';
  const body = await quickSearch(q);
  return NextResponse.json(body, {
    headers: {
      'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
      'server-timing': `search;dur=${body.ms};desc="${body.source}"`,
    },
  });
}
