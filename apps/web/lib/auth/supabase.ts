/**
 * Supabase Auth over its REST API (GoTrue), with no client SDK: the web keeps its own signed
 * session cookie (lib/auth/index.ts), so Supabase is only asked to prove who someone is.
 *
 * Magic link: the link we ask for is /auth/confirm?next=..., so set the Supabase "Magic Link"
 * email template's link to `{{ .RedirectTo }}&token_hash={{ .TokenHash }}` and allow
 * https://<site>/auth/confirm** as a redirect URL (docs/SETUP.md). OAuth uses PKCE: /auth/oauth/<provider> -> Supabase -> /auth/callback?code=.
 */

export type OAuthProvider = 'google' | 'github';
export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ['google', 'github'];

function base(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase Auth is not configured');
  return { url: url.replace(/\/$/, ''), key };
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const { url, key } = base();
  const res = await fetch(`${url}/auth/v1${path}`, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Supabase Auth ${path} answered ${res.status}`);
  return (await res.json()) as T;
}

interface AuthUser {
  id: string;
  email?: string;
}

/** Email a magic link. `redirectTo` (our /auth/confirm URL) arrives as {{ .RedirectTo }}. */
export async function sendMagicLink(email: string, redirectTo: string): Promise<void> {
  await call(`/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
    email,
    create_user: true,
  });
}

/** Verify the token hash from a magic link email; returns the Supabase user. */
export async function verifyTokenHash(tokenHash: string): Promise<AuthUser> {
  const r = await call<{ user: AuthUser }>('/verify', { type: 'email', token_hash: tokenHash });
  return r.user;
}

export function authorizeUrl(provider: OAuthProvider, redirectTo: string, challenge: string) {
  const { url } = base();
  const q = new URLSearchParams({
    provider,
    redirect_to: redirectTo,
    code_challenge: challenge,
    code_challenge_method: 's256',
  });
  return `${url}/auth/v1/authorize?${q}`;
}

export async function exchangeCode(code: string, verifier: string): Promise<AuthUser> {
  const r = await call<{ user: AuthUser }>('/token?grant_type=pkce', {
    auth_code: code,
    code_verifier: verifier,
  });
  return r.user;
}
