import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import k from '@/components/community/kit.module.css';
import { submitForPublicReview } from '@/lib/community/actions/systems';
import { asViewer } from '@/lib/community/db';
import { isCurator, requireUser } from '@/lib/community/session';
import { currentVersion, editorDraft, systemById } from '@/lib/community/systems';
import { toForm } from '@/lib/community/systemForm';
import { SystemEditor } from '../../SystemEditor';
import s from '../../studio-systems.module.css';

export const metadata: Metadata = {
  title: 'Edit design system',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EditSystemPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/studio/systems/edit/${id}`);
  const data = await asViewer(user, async (sql) => {
    const row = await systemById(sql, id);
    if (!row) return null;
    const [draft, version] = await Promise.all([editorDraft(sql, row), currentVersion(sql, row)]);
    return { row, draft, version };
  });
  if (!data) notFound();
  const { row, draft, version } = data;
  if (row.ownerId !== user.id && !isCurator(user)) notFound();

  return (
    <div className={k.page}>
      <header className={k.header}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <Link href="/studio/systems">Your systems</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{row.name}</span>
        </nav>
        <h1 className={k.title}>Edit {row.name}</h1>
        {row.original ? (
          <p className={k.muted}>
            Forked from <Link href={`/s/${row.original.slug}`}>{row.original.name}</Link>
            {row.original.creatorName ? ` by ${row.original.creatorName}` : ''}. The credit stays on
            every version and export.
          </p>
        ) : null}
      </header>
      {sp.created ? (
        <p className={`${k.notice} ${s.notice}`} role="status">
          Draft saved. Publish a version when it is ready.
        </p>
      ) : null}
      {sp.published ? (
        <p className={`${k.notice} ${s.notice}`} role="status">
          Version published.
        </p>
      ) : null}
      {row.ownerId === user.id && row.visibility === 'private' && row.currentVersionId ? (
        <form action={submitForPublicReview} className={s.ownerBar}>
          <input type="hidden" name="systemId" value={row.id} />
          <p className={k.muted}>
            Only you can see this system. Curators review it before it goes public.
          </p>
          <button type="submit" className={k.buttonSecondary}>
            Submit for public review
          </button>
        </form>
      ) : null}
      <SystemEditor
        initial={toForm(row.name, row.description ?? '', draft)}
        systemId={row.id}
        slug={row.slug}
        status={row.status}
        visibility={row.visibility}
        version={version?.version ?? null}
      />
    </div>
  );
}
