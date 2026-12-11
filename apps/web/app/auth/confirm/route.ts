import { NextResponse, type NextRequest } from 'next/server';
import {
  ensureLocalUser,
  mockAuthAllowed,
  sessionSecret,
  startSession,
  supabaseConfigured,
} from '@/lib/auth';
import { verifyTokenHash } from '@/lib/auth/supabase';
import { safeNext, verifyMagicToken } from '@/lib/auth/tokens';

/** Magic link landing: Supabase token hash, or the dev mock token. Sets the session, redirects. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const next = safeNext(q.get('next'));
  const fail = new URL('/signin', req.nextUrl.origin);
  fail.searchParams.set('next', next);
  fail.searchParams.set('error', 'link');

  let userId: string | null = null;
  const tokenHash = q.get('token_hash');
  if (tokenHash && supabaseConfigured()) {
    userId = await verifyTokenHash(tokenHash).then(
      (u) => u.id,
      () => null,
    );
  } else if (q.get('mock') && mockAuthAllowed()) {
    const secret = sessionSecret();
    const email = secret ? verifyMagicToken(secret, q.get('mock')) : null;
    if (email) userId = await ensureLocalUser(email);
  }
  if (!userId) return NextResponse.redirect(fail);
  await startSession(userId);
  return NextResponse.redirect(new URL(next, req.nextUrl.origin));
}
