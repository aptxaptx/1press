import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@1press/db';
import { endSession, mockAuthAllowed, startSession } from '@/lib/auth';
import { safeNext } from '@/lib/auth/tokens';

/**
 * Local e2e only: GET /api/community/dev-session?handle=…&next=…
 * Hard-disabled on any published or production host (see mockAuthAllowed).
 */
function localDevOnly(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if ((process.env.CURSOR_APP_ID?.trim() ?? '') !== '') return false;
  return mockAuthAllowed();
}

export async function GET(req: NextRequest) {
  if (!localDevOnly()) return new NextResponse('Not found', { status: 404 });
  const handle = req.nextUrl.searchParams.get('handle') ?? '';
  if (!/^[a-z0-9_]{2,30}$/.test(handle)) return new NextResponse('Not found', { status: 404 });
  const next = safeNext(req.nextUrl.searchParams.get('next'), '/');
  const rows = await db()<{ id: string }[]>`select id from profiles where handle = ${handle}`;
  if (!rows[0]) return new NextResponse('Unknown handle', { status: 404 });
  await startSession(rows[0].id);
  return NextResponse.redirect(new URL(next, req.nextUrl.origin));
}

export async function DELETE() {
  if (!localDevOnly()) return new NextResponse('Not found', { status: 404 });
  await endSession();
  return new NextResponse(null, { status: 204 });
}
