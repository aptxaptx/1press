import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { startSession, supabaseConfigured } from '@/lib/auth';
import { exchangeCode } from '@/lib/auth/supabase';
import { safeNext } from '@/lib/auth/tokens';

/** OAuth return from Supabase: exchange the code with the PKCE verifier, start the session. */
export async function GET(req: NextRequest) {
  const jar = await cookies();
  const [verifier, rawNext] = (jar.get('op_pkce')?.value ?? '').split('|');
  jar.delete({ name: 'op_pkce', path: '/auth' });
  const next = safeNext(rawNext);
  const code = req.nextUrl.searchParams.get('code');
  const fail = new URL(`/signin?error=oauth&next=${encodeURIComponent(next)}`, req.nextUrl.origin);
  if (!supabaseConfigured() || !code || !verifier) return NextResponse.redirect(fail);
  const user = await exchangeCode(code, verifier).catch(() => null);
  if (!user) return NextResponse.redirect(fail);
  await startSession(user.id);
  return NextResponse.redirect(new URL(next, req.nextUrl.origin));
}
