import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@1press/db';
import { requireUser } from '@/lib/auth';
import { AccountNav } from './AccountNav';
import s from './account.module.css';

export const metadata: Metadata = { title: 'Your account', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function MePage() {
  const user = await requireUser('/me');
  const [counts] = await db()<
    { saves: number; keys: number; pulls: number; collections: number }[]
  >`
    select
      (select count(*)::int from saves where user_id = ${user.id}) as saves,
      (select count(*)::int from api_keys where user_id = ${user.id} and revoked_at is null) as keys,
      (select count(*)::int from pulls where user_id = ${user.id}) as pulls,
      (select count(*)::int from collections where owner_id = ${user.id}) as collections`;
  const c = counts ?? { saves: 0, keys: 0, pulls: 0, collections: 0 };
  const name = user.name ?? user.handle ?? user.email ?? 'there';
  return (
    <div className={s.layout}>
      <AccountNav current="/me" role={user.role} />
      <div className={s.main}>
        <header className={s.header}>
          <h1 className={s.title}>Hello, {name}</h1>
          <p className={s.lede}>
            Signed in as {user.email ?? 'a member'}
            {user.handle ? (
              <>
                {' '}
                · <Link href={`/u/${user.handle}`}>@{user.handle}</Link>
              </>
            ) : null}
            {user.role !== 'member' ? ` · ${user.role}` : ''}
          </p>
        </header>
        <div className={s.cards}>
          <Link className={s.card} href="/me/saved">
            <span className={s.big}>{c.saves}</span>
            <span className={s.muted}>Saved items</span>
          </Link>
          <Link className={s.card} href="/me/collections">
            <span className={s.big}>{c.collections}</span>
            <span className={s.muted}>Collections</span>
          </Link>
          <Link className={s.card} href="/me/keys">
            <span className={s.big}>{c.keys}</span>
            <span className={s.muted}>Active API keys</span>
          </Link>
          <div className={s.card}>
            <span className={s.big}>{c.pulls}</span>
            <span className={s.muted}>Pulls you made</span>
          </div>
        </div>
        <section className={s.panel} aria-labelledby="mcp">
          <h2 id="mcp">Keep this taste in every screen</h2>
          <p className={s.muted}>
            Connect the 1press MCP to Claude, Cursor or ChatGPT and your AI searches the library and
            follows your workspace system.
          </p>
          <p>
            <Link href="/docs/mcp">Set up the MCP</Link> ·{' '}
            <Link href="/me/workspace">Choose your workspace system</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
