import type { Metadata } from 'next';
import { as, userClaims } from '@1press/db';
import { requireUser } from '@/lib/auth';
import { mySubmissions } from '@/lib/curation/queue';
import { SubmitForm } from './SubmitForm';
import s from './submit.module.css';

export const metadata: Metadata = {
  title: 'Submit an app',
  description: 'Suggest an app or screen for the 1press library. Curators review every submission.',
  robots: { index: false },
};
export const dynamic = 'force-dynamic';

const STATUS: Record<string, string> = {
  pending: 'Waiting for a curator',
  approved: 'In the library',
  rejected: 'Not accepted',
  changes_requested: 'Changes requested',
};

const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export default async function SubmitPage() {
  const user = await requireUser('/submit');
  const mine = await as(userClaims(user.id), (sql) => mySubmissions(sql, user.id));
  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>Submit an app</h1>
        <p className={s.lede}>
          Know an app with great taste? Send its link, and screenshots if you have them. A curator
          checks it against the <a href="/standard">taste standard</a>; approved apps join the
          library and the Explorer captures the rest.
        </p>
      </header>
      <SubmitForm />
      {mine.length ? (
        <section className={s.mine} aria-labelledby="mine">
          <h2 id="mine" className={s.h2}>
            Your submissions
          </h2>
          <ul className={s.list}>
            {mine.map((m) => (
              <li key={m.id} className={s.item}>
                <span className={s.url}>{m.url}</span>
                <span className={s.meta}>
                  <span className={s.status} data-status={m.status}>
                    {STATUS[m.status] ?? m.status}
                  </span>
                  {' · '}
                  {day.format(m.created_at)}
                </span>
                {m.reason ? <span className={s.reason}>{m.reason}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
