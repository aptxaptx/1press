import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asAnon } from '@/lib/community/db';
import { issueDate, listIssues } from '@/lib/community/weekly';
import s from './weekly.module.css';

export const metadata: Metadata = {
  title: 'Weekly breakdown',
  description:
    'Every week a curator or creator takes one standout app apart and explains why it works.',
  alternates: { canonical: '/weekly' },
};

export const revalidate = 300;

export default async function WeeklyArchive() {
  const issues = await asAnon((sql) => listIssues(sql, { publishedOnly: true }));
  const [latest, ...rest] = issues;
  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Weekly breakdown</h1>
        <p className={k.lede}>
          One standout app a week, taken apart by a curator or creator: what it does well, and why
          it works.
        </p>
      </header>
      {!latest ? (
        <Empty title="The first issue is on its way">
          <p>Issues are emailed to members and archived here.</p>
        </Empty>
      ) : (
        <>
          <Link href={`/weekly/${latest.slug}`} className={s.lead}>
            <span className={s.num}>
              Issue {latest.number} · {issueDate(latest.publishedAt)}
            </span>
            <span className={s.leadTitle}>{latest.title}</span>
            {latest.summary ? <span className={s.summary}>{latest.summary}</span> : null}
            <span className={s.meta}>
              {latest.appName ? `${latest.appName} · ` : ''}
              {latest.authorName ? `by ${latest.authorName}` : ''}
            </span>
          </Link>
          {rest.length ? (
            <section aria-labelledby="archive" className={k.section}>
              <h2 id="archive" className={k.h2}>
                Archive
              </h2>
              <ol className={s.list}>
                {rest.map((i) => (
                  <li key={i.id}>
                    <Link href={`/weekly/${i.slug}`} className={s.item}>
                      <span className={s.num}>Issue {i.number}</span>
                      <span className={s.itemTitle}>{i.title}</span>
                      <span className={s.meta}>
                        {i.appName ? `${i.appName} · ` : ''}
                        {issueDate(i.publishedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
