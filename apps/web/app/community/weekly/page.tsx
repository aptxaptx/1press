import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { issueDate, listIssues } from '@/lib/community/weekly';
import { requireCurator } from '../guard';
import { IssueForm } from './IssueForm';

export const metadata: Metadata = {
  title: 'Weekly breakdowns: write and send',
  robots: { index: false },
};
export const dynamic = 'force-dynamic';

export default async function CurateWeekly() {
  const user = await requireCurator('/community/weekly');
  const issues = await asViewer(user, (sql) => listIssues(sql));
  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Weekly breakdowns</h1>
        <p className={k.lede}>
          Write the issue, publish it to /weekly, then send it to every subscribed member once.
        </p>
      </header>
      <section aria-labelledby="issues">
        <h2 id="issues" className={k.h2}>
          Issues
        </h2>
        {issues.length ? (
          <table className={k.table}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Sent</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((i) => (
                <tr key={i.id}>
                  <td>{i.number}</td>
                  <td>
                    <Link href={`/community/weekly/${i.id}`}>{i.title}</Link>
                  </td>
                  <td>{i.publishedAt ? `Published ${issueDate(i.publishedAt)}` : 'Draft'}</td>
                  <td>
                    {i.sentAt
                      ? `${(i.recipients ?? 0).toLocaleString('en-US')} members`
                      : 'Not sent'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={k.muted}>No issues yet. Write the first one below.</p>
        )}
      </section>
      <section aria-labelledby="new" className={k.section}>
        <h2 id="new" className={k.h2}>
          New issue
        </h2>
        <IssueForm />
      </section>
    </div>
  );
}
