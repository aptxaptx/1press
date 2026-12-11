import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@1press/db';
import { endSession, mockAuthAllowed, startSession } from '@/lib/auth';
import { safeNext } from '@/lib/auth/tokens';

/**
 * Dev-only sign-in by handle, for e2e helpers and seeded staff accounts:
 * GET /api/community/dev-session?handle=dennis&next=/studio. DELETE signs out.
 * Off whenever the mock is off (production, or Supabase configured).
 */
export async function GET(req: NextRequest) {
  if (!mockAuthAllowed()) return new NextResponse('Not found', { status: 404 });
  const handle = req.nextUrl.searchParams.get('handle') ?? '';
  const next = safeNext(req.nextUrl.searchParams.get('next'), '/');
  const rows = await db()<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  if (!rows[0]) return new NextResponse('Unknown handle', { status: 404 });
  await startSession(rows[0].id);
  return NextResponse.redirect(new URL(next, req.nextUrl.origin));
}

export async function DELETE() {
  if (!mockAuthAllowed()) return new NextResponse('Not found', { status: 404 });
  await endSession();
  return new NextResponse(null, { status: 204 });
}
