import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { canEditPattern, STUDIO_STATUS_LABEL } from '@1press/community/studio';
import k from '@/components/community/kit.module.css';
import { withdrawStudioPattern } from '@/lib/community/actions/studio';
import { asViewer } from '@/lib/community/db';
import { isCreator, isCurator, requireUser } from '@/lib/community/session';
import { patternById, screenTypes } from '@/lib/community/studio';
import s from '../patterns.module.css';
import { StudioTabs } from '../StudioTabs';
import { PatternEditor } from './PatternEditor';

export const metadata: Metadata = { title: 'Edit pattern', robots: { index: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> };

export default async function EditPatternPage({ params, searchParams }: Props) {
  const { id } = await params;
  const user = await requireUser(`/studio/${id}`);
  if (!isCreator(user)) redirect('/studio');
  const [pattern, types] = await asViewer(user, (sql) =>
    Promise.all([patternById(sql, id), screenTypes(sql)]),
  );
  if (!pattern || pattern.creatorId !== user.id) notFound();
  if (pattern.status === 'published') redirect(`/p/${pattern.slug}`);
  const { created } = await searchParams;
  const editable = canEditPattern(pattern.status);

  return (
    <div className={k.page}>
      <header className={k.header}>
        <div className={k.row}>
          <span className={s.status} data-status={pattern.status}>
            {STUDIO_STATUS_LABEL[pattern.status] ?? pattern.status}
          </span>
        </div>
        <h1 className={k.title}>{pattern.title}</h1>
      </header>
      <StudioTabs current="/studio" curator={isCurator(user)} />
      {created ? (
        <p className={k.notice} role="status" style={{ marginBottom: 'var(--space-6)' }}>
          Draft created. Check the suggested tokens and tags, then add why points and a prompt.
        </p>
      ) : null}
      {pattern.reviewNote && editable ? (
        <div className={s.note} style={{ marginBottom: 'var(--space-6)' }}>
          <strong>Curator note:</strong> {pattern.reviewNote}
        </div>
      ) : null}
      {editable ? (
        <PatternEditor pattern={pattern} screenTypes={types} />
      ) : (
        <div className={k.stack}>
          <p className={k.lede}>
            This pattern is with a curator. Withdraw it to keep editing; you can submit again any
            time.
          </p>
          <form action={withdrawStudioPattern} className={k.row}>
            <input type="hidden" name="id" value={pattern.id} />
            <button className={k.buttonSecondary} type="submit">
              Withdraw to edit
            </button>
            <Link className={k.buttonGhost} href="/studio">
              Back to studio
            </Link>
          </form>
        </div>
      )}
    </div>
  );
}
