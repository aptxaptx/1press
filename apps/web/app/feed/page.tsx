import type { Metadata } from 'next';
import Link from 'next/link';
import { AddToCollection } from '@/components/community/AddToCollection';
import { Avatar } from '@/components/community/Avatar';
import { Empty } from '@/components/community/Empty';
import { ItemTile, TileGrid } from '@/components/community/ItemTile';
import k from '@/components/community/kit.module.css';
import { SaveButton } from '@/components/community/SaveButton';
import { VoteButton } from '@/components/community/VoteButton';
import { timeAgo } from '@/lib/community/comments';
import { asViewer } from '@/lib/community/db';
import { followedFeed } from '@/lib/community/feed';
import { socialState } from '@/lib/community/items';
import { requireUser } from '@/lib/community/session';
import s from './feed.module.css';

export const metadata: Metadata = { title: 'Your feed', robots: { index: false } };
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ after?: string }> };

export default async function FeedPage({ searchParams }: Props) {
  const { after } = await searchParams;
  const user = await requireUser('/feed');
  const { entries, next, following } = await asViewer(user, (sql) =>
    followedFeed(sql, user.id, after),
  );
  const social = await asViewer(user, (sql) =>
    socialState(
      sql,
      entries.map((e) => ({ type: e.type, id: e.id })),
      user.id,
    ),
  );

  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Your feed</h1>
        <p className={k.lede}>
          New patterns and design systems from the{' '}
          {following === 1 ? 'creator' : `${following} creators`} you follow.
        </p>
      </header>
      {following === 0 ? (
        <Empty title="You do not follow anyone yet">
          <p>
            Follow creators to see their new work here.{' '}
            <Link href="/creators">Browse creators</Link>.
          </p>
        </Empty>
      ) : entries.length === 0 ? (
        <Empty title={after ? 'You reached the end' : 'Nothing new yet'}>
          <p>
            {after ? (
              <Link href="/feed">Back to the newest</Link>
            ) : (
              'The creators you follow have not published yet.'
            )}{' '}
            Find more on <Link href="/creators">creators</Link>.
          </p>
        </Empty>
      ) : (
        <>
          <TileGrid label="Newest from creators you follow">
            {entries.map((e) => {
              const st = social.get(`${e.type}:${e.id}`)!;
              return (
                <li key={`${e.type}:${e.id}`}>
                  <ItemTile
                    card={e.card}
                    meta={
                      <span className={s.by}>
                        <Avatar name={e.creator.name} url={e.creator.avatarUrl} size={24} />
                        <span>
                          {e.creator.name} · <time dateTime={e.at}>{timeAgo(e.at)}</time>
                        </span>
                      </span>
                    }
                    actions={
                      <>
                        <SaveButton
                          itemType={e.type}
                          itemId={e.id}
                          initial={st.saved}
                          count={st.saves}
                          signedIn
                          label={e.card.title}
                        />
                        <VoteButton
                          itemType={e.type}
                          itemId={e.id}
                          initial={st.voted}
                          count={st.votes}
                          signedIn
                          label={e.card.title}
                        />
                        <AddToCollection
                          itemType={e.type}
                          itemId={e.id}
                          signedIn
                          label={e.card.title}
                        />
                      </>
                    }
                  />
                </li>
              );
            })}
          </TileGrid>
          <nav aria-label="Feed pages" className={s.pager}>
            {after ? (
              <Link href="/feed" className={k.buttonSecondary}>
                Newest
              </Link>
            ) : null}
            {next ? (
              <Link href={`/feed?after=${next}`} className={k.buttonSecondary} rel="next">
                Older
              </Link>
            ) : null}
          </nav>
        </>
      )}
    </div>
  );
}
