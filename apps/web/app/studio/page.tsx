import type { Metadata } from 'next';
import Link from 'next/link';
import { STUDIO_STATUS_LABEL } from '@1press/community/studio';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { isCreator, isCurator, requireUser } from '@/lib/community/session';
import { myPatterns } from '@/lib/community/studio';
import s from './patterns.module.css';
import { StudioTabs } from './StudioTabs';

export const metadata: Metadata = { title: 'Studio', robots: { index: false } };

type Props = { searchParams: Promise<{ submitted?: string }> };

export default async function StudioPage({ searchParams }: Props) {
  const user = await requireUser('/studio');
  if (!isCreator(user)) {
    return (
      <div className={`${k.page} ${k.narrow}`}>
        <header className={k.header}>
          <h1 className={k.title}>Studio</h1>
          <p className={k.lede}>
            The studio is where creators publish patterns and design systems, credited to them on
            every pull.
          </p>
        </header>
        <div className={k.row}>
          <Link className={k.button} href="/creators/apply">
            Apply to be a creator
          </Link>
          <Link className={k.buttonSecondary} href="/studio/analytics">
            See your pulls
          </Link>
        </div>
      </div>
    );
  }
  const { submitted } = await searchParams;
  const patterns = await asViewer(user, (sql) => myPatterns(sql, user.id));
  return (
    <div className={k.page}>
      <div className={s.top}>
        <header className={k.stack}>
          <h1 className={k.title}>Studio</h1>
          <p className={k.lede}>Drafts are private until a curator approves them.</p>
        </header>
        <Link className={k.button} href="/studio/new">
          New pattern
        </Link>
      </div>
      <StudioTabs current="/studio" curator={isCurator(user)} />
      {submitted ? (
        <p className={k.notice} role="status" style={{ marginBottom: 'var(--space-6)' }}>
          Submitted for review. A curator usually replies within a few days.
        </p>
      ) : null}
      {patterns.length === 0 ? (
        <Empty title="No patterns yet">
          <p>Upload a screenshot, explain why it works, and send it for review.</p>
          <Link className={k.button} href="/studio/new">
            New pattern
          </Link>
        </Empty>
      ) : (
        <ul className={s.list} aria-label="Your patterns">
          {patterns.map((p) => (
            <li key={p.id} className={s.item}>
              <img
                className={s.thumb}
                src={p.imageUrl}
                alt=""
                width={160}
                height={100}
                loading="lazy"
              />
              <div className={s.itemBody}>
                <Link
                  className={s.itemTitle}
                  href={p.status === 'published' ? `/p/${p.slug}` : `/studio/${p.id}`}
                >
                  {p.title}
                </Link>
                <span className={`${k.small} ${k.muted}`}>
                  {p.screenType ? `${p.screenType.replace(/-/g, ' ')} · ` : ''}Updated{' '}
                  {p.updatedAt.toISOString().slice(0, 10)}
                </span>
                {p.reviewNote && (p.status === 'changes_requested' || p.status === 'rejected') ? (
                  <p className={s.note}>
                    <strong>Curator note:</strong> {p.reviewNote}
                  </p>
                ) : null}
              </div>
              <div className={k.row}>
                <span className={s.status} data-status={p.status}>
                  {STUDIO_STATUS_LABEL[p.status] ?? p.status}
                </span>
                {p.status !== 'published' ? (
                  <Link className={k.buttonSecondary} href={`/studio/${p.id}`}>
                    {p.status === 'review' ? 'View' : 'Edit'}
                    <span className={k.visuallyHidden}> {p.title}</span>
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
