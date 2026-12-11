import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { isCreator, requireUser } from '@/lib/community/session';
import { ownSystems } from '@/lib/community/systems';
import s from './studio-systems.module.css';

export const metadata: Metadata = {
  title: 'Your design systems',
  robots: { index: false, follow: false },
};

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export default async function StudioSystemsPage() {
  const user = await requireUser('/studio/systems');
  const systems = await asViewer(user, (sql) => ownSystems(sql, user.id));
  const creator = isCreator(user);

  return (
    <div className={k.page}>
      <header className={s.top}>
        <div className={k.header} style={{ marginBottom: 0 }}>
          <h1 className={k.title}>Your design systems</h1>
          <p className={k.lede}>
            Systems you made and systems you forked. Publishing makes a new version; pulls record
            which version was used.
          </p>
        </div>
        {creator ? (
          <Link className={k.button} href="/studio/systems/new">
            New system
          </Link>
        ) : null}
      </header>

      {!creator ? (
        <p className={`${k.notice} ${s.notice}`}>
          Members can fork any public system and edit the fork here. To publish your own systems,{' '}
          <Link href="/creators/apply">apply to be a creator</Link>.
        </p>
      ) : null}

      {systems.length === 0 ? (
        <Empty title="No systems yet">
          <p>
            {creator
              ? 'Start from the 1press starter and make it yours, or fork a system you like.'
              : 'Fork a system you like to make it yours.'}
          </p>
          <Link className={k.buttonSecondary} href="/systems">
            Browse systems
          </Link>
        </Empty>
      ) : (
        <ul className={s.list}>
          {systems.map((sys) => (
            <li key={sys.id} className={s.item}>
              <div className={s.info}>
                <Link href={`/studio/systems/edit/${sys.id}`} className={s.name}>
                  {sys.name}
                </Link>
                <span className={`${k.small} ${k.muted}`}>
                  {sys.source === 'fork' && sys.original ? `Fork of ${sys.original.name} · ` : ''}
                  {sys.status} · {sys.visibility} · {sys.pulls.toLocaleString('en-US')} pulls ·
                  updated {dateFmt.format(sys.updatedAt)}
                  {sys.draft ? ' · unpublished edits' : ''}
                </span>
              </div>
              <div className={s.links}>
                <Link className={k.buttonSecondary} href={`/studio/systems/edit/${sys.id}`}>
                  Edit
                </Link>
                {sys.currentVersionId ? (
                  <Link className={k.buttonGhost} href={`/s/${sys.slug}`}>
                    View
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
