import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { supabaseConfigured } from '@/lib/auth';
import { authorizeUrl, OAUTH_PROVIDERS, type OAuthProvider } from '@/lib/auth/supabase';
import { pkcePair, safeNext } from '@/lib/auth/tokens';

const PKCE_COOKIE = 'op_pkce';

/** Start Google or GitHub sign-in through Supabase with PKCE. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!supabaseConfigured() || !OAUTH_PROVIDERS.includes(provider as OAuthProvider))
    return new NextResponse('Not found', { status: 404 });
  const next = safeNext(req.nextUrl.searchParams.get('next'));
  const { verifier, challenge } = pkcePair();
  (await cookies()).set(PKCE_COOKIE, `${verifier}|${next}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/auth',
    maxAge: 600,
  });
  const back = new URL('/auth/callback', req.nextUrl.origin).toString();
  return NextResponse.redirect(authorizeUrl(provider as OAuthProvider, back, challenge));
}
