import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@1press/db';
import { DEV_COOKIE, mockAuthAllowed, signSession } from '@/lib/community/session';

/**
 * Dev-only sign-in for the community lane until main's auth (P1-30) lands:
 * GET /api/community/dev-session?handle=dennis&next=/studio. DELETE signs out.
 */
export async function GET(req: NextRequest) {
  if (!mockAuthAllowed()) return new NextResponse('Not found', { status: 404 });
  const handle = req.nextUrl.searchParams.get('handle') ?? '';
  const next = req.nextUrl.searchParams.get('next') ?? '/';
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/';
  const rows = await db()<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  if (!rows[0]) return new NextResponse('Unknown handle', { status: 404 });
  const res = NextResponse.redirect(new URL(safeNext, req.nextUrl.origin));
  res.cookies.set(DEV_COOKIE, signSession(rows[0].id), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  return res;
}

export async function DELETE() {
  const res = new NextResponse(null, { status: 204 });
  res.cookies.delete(DEV_COOKIE);
  return res;
}
