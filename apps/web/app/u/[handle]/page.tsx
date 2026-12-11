import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BADGE_LABELS, pullLine, profileHref } from '@1press/community';
import { Avatar } from '@/components/community/Avatar';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asAnon, asViewer } from '@/lib/community/db';
import { isFollowing, profileByHandle, publishedWork } from '@/lib/community/profiles';
import { currentUser } from '@/lib/community/session';
import { FollowButton } from './FollowButton';
import s from './profile.module.css';

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const p = await asAnon((sql) =>
    profileByHandle(sql, decodeURIComponent(handle).replace(/^@/, '')),
  );
  if (!p) return { title: 'Creator not found', robots: { index: false } };
  const title = `${p.name} (@${p.handle}) on 1press`;
  const description =
    p.bio?.slice(0, 155) ||
    `${p.name} publishes patterns and design systems on 1press. ${pullLine(p.pulls)}.`;
  return {
    title,
    description,
    alternates: { canonical: profileHref(p.handle) },
    openGraph: { title, description, type: 'profile', url: profileHref(p.handle) },
  };
}

export default async function ProfilePage({ params }: Props) {
  const { handle: raw } = await params;
  const handle = decodeURIComponent(raw).replace(/^@/, '');
  const viewer = await currentUser();
  const profile = await asAnon((sql) => profileByHandle(sql, handle));
  if (!profile) notFound();
  const [work, following] = await Promise.all([
    asAnon((sql) => publishedWork(sql, profile.id)),
    viewer && viewer.id !== profile.id
      ? asViewer(viewer, (sql) => isFollowing(sql, viewer.id, profile.id))
      : Promise.resolve(false),
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    alternateName: `@${profile.handle}`,
    url: `https://1press.com${profileHref(profile.handle)}`,
    ...(profile.avatarUrl ? { image: profile.avatarUrl } : {}),
    ...(profile.bio ? { description: profile.bio } : {}),
    ...(profile.links.length ? { sameAs: profile.links.map((l) => l.url) } : {}),
    ...(profile.specialties.length ? { knowsAbout: profile.specialties } : {}),
  };

  return (
    <div className={k.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <header className={s.head}>
        <Avatar name={profile.name} url={profile.avatarUrl} size={96} />
        <div className={s.who}>
          <h1 className={k.title}>{profile.name}</h1>
          <p className={k.muted}>
            @{profile.handle}
            {profile.location ? ` · ${profile.location}` : ''}
          </p>
          {profile.bio ? <p className={s.bio}>{profile.bio}</p> : null}
          {profile.badges.length ? (
            <ul className={s.badges} aria-label="Badges">
              {profile.badges.map((b) => (
                <li key={b} className={k.pill}>
                  {b === 'founding' && profile.foundingNumber
                    ? `Founding creator #${profile.foundingNumber}`
                    : BADGE_LABELS[b]}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className={s.actions}>
          {viewer?.id === profile.id ? (
            <Link className={k.buttonSecondary} href="/studio">
              Open studio
            </Link>
          ) : (
            <FollowButton
              creatorId={profile.id}
              handle={profile.handle}
              initial={following}
              signedIn={Boolean(viewer)}
            />
          )}
        </div>
      </header>

      <dl className={s.stats}>
        <div className={k.stat}>
          <dt className={k.statLabel}>Total pulls</dt>
          <dd className={k.statValue}>{profile.pulls.toLocaleString('en-US')}</dd>
        </div>
        <div className={k.stat}>
          <dt className={k.statLabel}>Pulls this week</dt>
          <dd className={k.statValue}>{profile.pulls7d.toLocaleString('en-US')}</dd>
        </div>
        <div className={k.stat}>
          <dt className={k.statLabel}>Followers</dt>
          <dd className={k.statValue}>{profile.followers.toLocaleString('en-US')}</dd>
        </div>
        <div className={k.stat}>
          <dt className={k.statLabel}>Published</dt>
          <dd className={k.statValue}>{work.length}</dd>
        </div>
      </dl>

      {profile.specialties.length || profile.links.length ? (
        <div className={s.meta}>
          {profile.specialties.length ? (
            <ul className={s.tags} aria-label="Specialties">
              {profile.specialties.map((t) => (
                <li key={t} className={k.pillMuted}>
                  {t}
                </li>
              ))}
            </ul>
          ) : null}
          {profile.links.length ? (
            <ul className={s.links} aria-label="Links">
              {profile.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} rel="me noopener" target="_blank">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <section className={k.section} aria-labelledby="work">
        <h2 id="work" className={k.h2}>
          Published work
        </h2>
        {work.length === 0 ? (
          <Empty title="Nothing published yet">
            <p>
              Patterns and design systems from @{profile.handle} will show here once a curator
              approves them.
            </p>
          </Empty>
        ) : (
          <ul className={s.work}>
            {work.map((w) => (
              <li key={w.id}>
                <Link
                  className={s.item}
                  href={w.kind === 'pattern' ? `/p/${w.slug}` : `/s/${w.slug}`}
                >
                  <span className={s.thumb}>
                    {w.imageUrl ? (
                      <img src={w.imageUrl} alt="" loading="lazy" />
                    ) : w.swatches.length > 0 ? (
                      <span className={s.palette} aria-hidden="true">
                        {w.swatches.map((c, i) => (
                          <span key={i} style={{ background: c }} />
                        ))}
                      </span>
                    ) : (
                      <span className={s.sysMark}>Design system</span>
                    )}
                  </span>
                  <span className={s.itemTitle}>{w.title}</span>
                  <span className={`${k.small} ${k.muted}`}>
                    {w.kind === 'pattern' ? 'Pattern' : 'Design system'} ·{' '}
                    {w.pulls.toLocaleString('en-US')} pulls
                    {w.featured ? ' · Featured' : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
