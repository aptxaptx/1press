import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import { isCreator, requireUser } from '@/lib/community/session';
import { starterDraft } from '@/lib/community/systems';
import { toForm } from '@/lib/community/systemForm';
import { SystemEditor } from '../SystemEditor';
import s from '../studio-systems.module.css';

export const metadata: Metadata = {
  title: 'New design system',
  robots: { index: false, follow: false },
};

export default async function NewSystemPage() {
  const user = await requireUser('/studio/systems/new');
  if (!isCreator(user)) {
    return (
      <div className={`${k.page} ${k.narrow}`}>
        <h1 className={k.title}>Only creators publish systems</h1>
        <p className={k.lede} style={{ marginTop: 'var(--space-3)' }}>
          Fork any public system to make it yours, or apply to publish your own.
        </p>
        <div className={k.row} style={{ marginTop: 'var(--space-6)' }}>
          <Link className={k.button} href="/creators/apply">
            Apply to publish
          </Link>
          <Link className={k.buttonSecondary} href="/systems">
            Browse systems
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className={k.page}>
      <header className={k.header}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <Link href="/studio/systems">Your systems</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">New</span>
        </nav>
        <h1 className={k.title}>New design system</h1>
        <p className={k.lede}>
          Starts from the 1press tokens. Change what you like; the preview follows. A curator reviews
          new public systems before they go live.
        </p>
      </header>
      <SystemEditor
        initial={toForm('', '', starterDraft())}
        systemId={null}
        slug={null}
        status={null}
        visibility={null}
        version={null}
      />
    </div>
  );
}
