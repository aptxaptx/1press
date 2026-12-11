import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { currentUser, isCreator } from '@/lib/community/session';
import { ApplyForm } from './ApplyForm';

export const metadata: Metadata = {
  title: 'Apply to publish on 1press',
  description:
    'Share your portfolio. Curators review every application against the 1press taste standard.',
  alternates: { canonical: '/creators/apply' },
};

export default async function ApplyPage() {
  const user = await currentUser();
  const existing = user
    ? await asViewer(
        user,
        (sql) => sql<{ status: string; reason: string | null; created_at: Date }[]>`
        select status, reason, created_at from creator_applications where profile_id = ${user.id} order by created_at desc limit 1`,
      )
    : [];
  const app = existing[0];
  return (
    <main className={`${k.page} ${k.narrow}`} id="main">
      <header className={k.header}>
        <h1 className={k.title}>Publish your taste</h1>
        <p className={k.lede}>
          Creators publish patterns and design systems that builders pull into their products. Every
          pull is credited to you. The first 100 creators get a founding badge and featured
          placement.
        </p>
      </header>
      <ol
        className={k.stack}
        style={{ paddingLeft: 'var(--space-5)', marginBottom: 'var(--space-10)' }}
      >
        <li>Share a portfolio link and a note on the kind of work you do.</li>
        <li>
          A curator reviews it against the <Link href="/standard">taste standard</Link>.
        </li>
        <li>Once approved, your studio opens and you can submit work.</li>
      </ol>
      {!user ? (
        <div className={k.notice}>
          <p>
            <Link href="/signin?next=/creators/apply">Sign in</Link> to apply. Have an invite link?
            Open it and you skip review.
          </p>
        </div>
      ) : isCreator(user) ? (
        <div className={k.notice}>
          <p>
            You are already a creator. <Link href="/studio">Open your studio</Link>.
          </p>
        </div>
      ) : app?.status === 'pending' ? (
        <div className={k.notice} role="status">
          <p>Your application is in review. We will notify you when a curator decides.</p>
        </div>
      ) : (
        <>
          {app?.status === 'rejected' ? (
            <p className={k.notice} style={{ marginBottom: 'var(--space-6)' }}>
              Your last application was not approved{app.reason ? `: ${app.reason}` : '.'} You can
              apply again.
            </p>
          ) : null}
          <ApplyForm />
        </>
      )}
    </main>
  );
}
