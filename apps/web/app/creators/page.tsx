import type { Metadata } from 'next';
import Link from 'next/link';
import { badgesFor, BADGE_LABELS, countLabel, profileHref } from '@1press/community';
import { Avatar } from '@/components/community/Avatar';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asAnon, num } from '@/lib/community/db';
import s from './creators.module.css';

export const metadata: Metadata = {
  title: 'Creators on 1press',
  description:
    'Designers who publish patterns and design systems on 1press. Every pull of their work is credited to them.',
  alternates: { canonical: '/creators' },
};

export const revalidate = 300;

export default async function CreatorsPage() {
  const creators = await asAnon(
    (sql) => sql<Record<string, unknown>[]>`
      select p.handle, coalesce(p.name, p.handle) as name, p.avatar_url, p.bio, p.specialties, p.badges, p.founding_number,
        coalesce(cs.pulls, 0) as pulls, coalesce(cs.followers, 0) as followers
      from profiles p left join creator_stats cs on cs.creator_id = p.id
      where p.role in ('creator', 'curator', 'admin') and p.handle is not null and p.creator_since is not null
      order by coalesce(cs.pulls_7d, 0) desc, coalesce(cs.pulls, 0) desc, p.creator_since
      limit 120`,
  );
  return (
    <main className={k.page} id="main">
      <header className={s.top}>
        <div className={k.header} style={{ marginBottom: 0 }}>
          <h1 className={k.title}>Creators</h1>
          <p className={k.lede}>
            Designers who publish their taste here. Every pull of their work is credited to them, in
            the site, the MCP and every export.
          </p>
        </div>
        <Link className={k.button} href="/creators/apply">
          Apply to publish
        </Link>
      </header>
      {creators.length === 0 ? (
        <Empty title="No creators yet">
          <p>The first 100 creators get a founding badge and featured placement.</p>
        </Empty>
      ) : (
        <ul className={s.list}>
          {creators.map((c) => {
            const pulls = num(c.pulls);
            const badges = badgesFor((c.badges as string[]) ?? [], pulls);
            return (
              <li key={String(c.handle)}>
                <Link className={`${k.card} ${s.creator}`} href={profileHref(String(c.handle))}>
                  <span className={s.ident}>
                    <Avatar name={String(c.name)} url={c.avatar_url as string | null} size={48} />
                    <span>
                      <span className={s.name}>{String(c.name)}</span>
                      <span className={`${k.small} ${k.muted}`}>@{String(c.handle)}</span>
                    </span>
                  </span>
                  {c.bio ? <span className={s.bio}>{String(c.bio)}</span> : null}
                  <span className={`${k.small} ${k.muted}`}>
                    {pulls.toLocaleString('en-US')} pulls ·{' '}
                    {num(c.followers).toLocaleString('en-US')} followers
                  </span>
                  {badges.length ? (
                    <span className={k.row}>
                      {badges.map((b) => (
                        <span key={b} className={k.pill}>
                          {b === 'founding' && c.founding_number
                            ? `Founding #${String(c.founding_number)}`
                            : BADGE_LABELS[b]}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
