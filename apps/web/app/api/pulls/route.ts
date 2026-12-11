import { NextResponse, type NextRequest } from 'next/server';
import { currentUser } from '@/lib/community/session';
import { logPull, parsePull, visitorHash } from '@/lib/library/pulls';

/** Log a pull from the website (Copy prompt, export). Anonymous when signed out. */
export async function POST(req: NextRequest) {
  const input = parsePull(await req.json().catch(() => null));
  if (!input) return NextResponse.json({ error: 'Not a pull we can log.' }, { status: 400 });
  const user = await currentUser().catch(() => null);
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? '';
  const day = new Date().toISOString().slice(0, 10);
  const visitor = user
    ? null
    : visitorHash(
        ip,
        req.headers.get('user-agent') ?? '',
        day,
        process.env.ONEPRESS_SESSION_SECRET ?? 'dev',
      );
  const pulls = await logPull(input, { userId: user?.id ?? null, visitor });
  if (pulls === null) return NextResponse.json({ error: 'Item not found.' }, { status: 404 });
  return NextResponse.json({ pulls }, { headers: { 'cache-control': 'no-store' } });
}
