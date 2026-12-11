import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PressMascot } from '@1press/ui';
import { getSessionUser, mockAuthAllowed, supabaseConfigured } from '@/lib/auth';
import { safeNext } from '@/lib/auth/tokens';
import { SignInForm } from './SignInForm';
import s from './signin.module.css';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to save patterns, build collections and get an API key.',
  robots: { index: false },
};
export const dynamic = 'force-dynamic';

const ERRORS: Record<string, string> = {
  link: 'That link expired or was already used. Ask for a new one.',
  oauth: 'Sign-in did not finish. Try again.',
};

export default async function SignInPage(props: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const q = await props.searchParams;
  const next = safeNext(q.next);
  if (await getSessionUser()) redirect(next);
  const providers = supabaseConfigured();
  return (
    <div className={s.page}>
      <section className={s.panel} aria-labelledby="signin-title">
        <PressMascot size={88} className={s.mascot} />
        <h1 id="signin-title" className={s.title}>
          Sign in to 1press
        </h1>
        <p className={s.lede}>
          Save patterns, follow creators and get an API key. Browsing, search and Copy prompt never
          need an account.
        </p>
        {q.error && ERRORS[q.error] ? (
          <p className={s.error} role="alert">
            {ERRORS[q.error]}
          </p>
        ) : null}
        <SignInForm next={next} mock={mockAuthAllowed()} />
        {providers ? (
          <div className={s.providers}>
            <p className={s.or}>or continue with</p>
            <a className={s.provider} href={`/auth/oauth/google?next=${encodeURIComponent(next)}`}>
              Google
            </a>
            <a className={s.provider} href={`/auth/oauth/github?next=${encodeURIComponent(next)}`}>
              GitHub
            </a>
          </div>
        ) : null}
        <p className={s.fine}>
          By signing in you agree to the <a href="/terms">terms</a> and{' '}
          <a href="/privacy">privacy policy</a>.
        </p>
      </section>
    </div>
  );
}
