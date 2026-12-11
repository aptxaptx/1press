import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isUuid } from '@1press/community/social';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { issueById, issueDate } from '@/lib/community/weekly';
import { requireCurator } from '../../guard';
import { IssueForm } from '../IssueForm';
import { IssueControls } from './IssueControls';

export const metadata: Metadata = { title: 'Edit weekly breakdown', robots: { index: false } };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export default async function EditIssue({ params }: Props) {
  const { id } = await params;
  const user = await requireCurator(`/community/weekly/${id}`);
  if (!isUuid(id)) notFound();
  const issue = await asViewer(user, (sql) => issueById(sql, id));
  if (!issue) notFound();
  return (
    <div className={k.page}>
      <nav
        aria-label="Breadcrumb"
        className={`${k.small} ${k.muted}`}
        style={{ marginBottom: 'var(--space-4)' }}
      >
        <Link href="/community/weekly">Weekly breakdowns</Link> /{' '}
        <span aria-current="page">Issue {issue.number}</span>
      </nav>
      <header className={k.header}>
        <h1 className={k.title}>
          Issue {issue.number}: {issue.title}
        </h1>
        <p className={k.muted}>
          {issue.publishedAt ? `Published ${issueDate(issue.publishedAt)}` : 'Draft'}
          {issue.sentAt
            ? ` · Sent to ${(issue.recipients ?? 0).toLocaleString('en-US')} members`
            : ''}{' '}
          · <Link href={`/weekly/${issue.slug}`}>{issue.publishedAt ? 'View' : 'Preview'}</Link>
        </p>
      </header>
      <IssueControls
        id={issue.id}
        published={Boolean(issue.publishedAt)}
        sent={Boolean(issue.sentAt)}
        recipients={issue.recipients}
      />
      <section aria-labelledby="edit" className={k.section}>
        <h2 id="edit" className={k.h2}>
          Edit
        </h2>
        <IssueForm
          initial={{
            id: issue.id,
            title: issue.title,
            summary: issue.summary,
            body: issue.body,
            appSlug: issue.appSlug,
          }}
        />
      </section>
    </div>
  );
}
