'use server';

import { headers } from 'next/headers';
import { site } from '@/lib/site';
import { mockAuthAllowed, sessionSecret, supabaseConfigured } from './index';
import { allow } from './limit';
import { sendMagicLink } from './supabase';
import { normalizeEmail, safeNext, signMagicToken } from './tokens';

export interface SignInState {
  status: 'idle' | 'sent' | 'error';
  email?: string;
  message?: string;
  /** Mock mode only: the link a real email would carry. */
  devLink?: string;
}

/** In production the configured site URL, never a Host header someone could forge. */
async function origin(): Promise<string> {
  if (process.env.NODE_ENV === 'production') return site.url;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!host) return site.url;
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

async function clientKey(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'local';
}

export async function requestMagicLink(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = normalizeEmail(String(form.get('email') ?? ''));
  const next = safeNext(String(form.get('next') ?? ''));
  if (!email) return { status: 'error', message: 'Enter a valid email address.' };
  // Per email always; per network only in production (shared offices sit behind one address).
  const perNetwork =
    process.env.NODE_ENV !== 'production' || allow(`signin:${await clientKey()}`, 30, 10 * 60_000);
  if (!perNetwork || !allow(`signin:${email}`, 3, 10 * 60_000))
    return {
      status: 'error',
      email,
      message: 'Too many links requested. Try again in 10 minutes.',
    };

  const confirm = new URL('/auth/confirm', await origin());
  confirm.searchParams.set('next', next);

  if (supabaseConfigured()) {
    try {
      await sendMagicLink(email, confirm.toString());
    } catch {
      return { status: 'error', email, message: 'We could not send the link. Try again shortly.' };
    }
    return { status: 'sent', email };
  }

  const secret = sessionSecret();
  if (!mockAuthAllowed() || !secret)
    return { status: 'error', email, message: 'Sign-in is not available yet.' };
  confirm.searchParams.set('mock', signMagicToken(secret, email));
  const devLink = confirm.pathname + confirm.search;
  console.info(`[auth] dev magic link for ${email}: ${confirm.toString()}`);
  return { status: 'sent', email, devLink };
}
