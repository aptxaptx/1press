import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import { redeemInvite } from '@/lib/community/actions/creators';
import { currentUser, isCreator } from '@/lib/community/session';

export const metadata: Metadata = { title: 'Creator invite', robots: { index: false } };

const ERRORS: Record<string, string> = {
  expired: 'This invite has expired. Ask the person who sent it for a new one.',
  used: 'This invite was already used by someone else.',
  invalid: 'This invite link is not valid.',
};

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> };

export default async function InvitePage({ params, searchParams }: Props) {
  const { code } = await params;
  const { error } = await searchParams;
  const user = await currentUser();
  return (
    <main className={`${k.page} ${k.narrow}`} id="main">
      <header className={k.header}>
        <h1 className={k.title}>You are invited to publish on 1press</h1>
        <p className={k.lede}>
          Invited creators skip review. Accept to open your studio and publish patterns and design
          systems with your name on them.
        </p>
      </header>
      {error ? (
        <p className={k.error} role="alert" style={{ marginBottom: 'var(--space-6)' }}>
          {ERRORS[error] ?? ERRORS.invalid}
        </p>
      ) : null}
      {isCreator(user) ? (
        <p className={k.notice}>
          You are already a creator. <Link href="/studio">Open your studio</Link>.
        </p>
      ) : user ? (
        <form action={redeemInvite}>
          <input type="hidden" name="code" value={decodeURIComponent(code)} />
          <button className={k.button} type="submit">
            Accept invite
          </button>
        </form>
      ) : (
        <Link
          className={k.button}
          href={`/signin?next=${encodeURIComponent(`/creators/invite/${code}`)}`}
        >
          Sign in to accept
        </Link>
      )}
    </main>
  );
}
