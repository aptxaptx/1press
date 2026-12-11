import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { profileHref } from '@/lib/community/links';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { reviewApplication } from '@/lib/community/actions/creators';
import { asViewer } from '@/lib/community/db';
import { currentUser, isCurator } from '@/lib/community/session';
import s from '../creators.module.css';
import { InviteForm } from './InviteForm';

export const metadata: Metadata = { title: 'Creator applications', robots: { index: false } };

export default async function ReviewPage() {
  const user = await currentUser();
  if (!isCurator(user)) redirect('/creators');
  const [apps, invites] = await asViewer(user, (sql) =>
    Promise.all([
      sql<Record<string, unknown>[]>`
        select a.id, a.portfolio_url, a.note, a.created_at, p.handle, coalesce(p.name, p.handle) as name
        from creator_applications a join profiles p on p.id = a.profile_id
        where a.status = 'pending' order by a.created_at`,
      sql<Record<string, unknown>[]>`
        select i.note, i.created_at, i.expires_at, i.used_at, p.handle as used_by
        from creator_invites i left join profiles p on p.id = i.used_by order by i.created_at desc limit 20`,
    ]),
  );
  return (
    <main className={k.page} id="main">
      <header className={k.header}>
        <h1 className={k.title}>Creator applications</h1>
        <p className={k.lede}>
          Approve against the taste standard. Approval opens the studio and, for the first 100,
          grants the founding badge.
        </p>
      </header>
      {apps.length === 0 ? (
        <Empty title="No applications waiting" />
      ) : (
        <ul className={s.queue}>
          {apps.map((a) => (
            <li key={String(a.id)} className={k.card}>
              <div className={k.row} style={{ justifyContent: 'space-between' }}>
                <strong>
                  {String(a.name)}{' '}
                  {a.handle ? (
                    <a href={profileHref(String(a.handle))}>@{String(a.handle)}</a>
                  ) : null}
                </strong>
                <span className={`${k.small} ${k.muted}`}>
                  {(a.created_at as Date).toISOString().slice(0, 10)}
                </span>
              </div>
              <a href={String(a.portfolio_url)} target="_blank" rel="noopener noreferrer">
                {String(a.portfolio_url)}
              </a>
              {a.note ? <p>{String(a.note)}</p> : null}
              <form action={reviewApplication} className={k.row}>
                <input type="hidden" name="id" value={String(a.id)} />
                <label className={k.visuallyHidden} htmlFor={`reason-${String(a.id)}`}>
                  Reason (shown to the applicant when rejected)
                </label>
                <input
                  className={k.input}
                  style={{ flex: 1, minWidth: 200 }}
                  id={`reason-${String(a.id)}`}
                  name="reason"
                  placeholder="Reason, if rejecting"
                />
                <button className={k.button} name="decision" value="approve" type="submit">
                  Approve
                </button>
                <button className={k.buttonSecondary} name="decision" value="reject" type="submit">
                  Reject
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <section className={k.section} aria-labelledby="invites">
        <h2 id="invites" className={k.h2}>
          Invite links
        </h2>
        <p className={k.muted} style={{ marginBottom: 'var(--space-4)' }}>
          Invited creators skip review. Each link works for one person for 30 days.
        </p>
        <InviteForm />
        {invites.length ? (
          <table className={k.table} style={{ marginTop: 'var(--space-6)' }}>
            <thead>
              <tr>
                <th scope="col">Note</th>
                <th scope="col">Created</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((i, n) => (
                <tr key={n}>
                  <td>{String(i.note ?? '')}</td>
                  <td>{(i.created_at as Date).toISOString().slice(0, 10)}</td>
                  <td>
                    {i.used_at
                      ? `Used by @${String(i.used_by)}`
                      : (i.expires_at as Date) < new Date()
                        ? 'Expired'
                        : 'Open'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>
    </main>
  );
}
