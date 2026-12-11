import type { Metadata } from 'next';
import { CollectionCard } from '@/components/community/CollectionCard';
import t from '@/components/community/collections.module.css';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { myCollections } from '@/lib/community/collections';
import { asViewer } from '@/lib/community/db';
import { requireUser } from '@/lib/community/session';
import { CollectionForm } from './CollectionForm';

export const metadata: Metadata = { title: 'Your collections', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function MyCollectionsPage() {
  const user = await requireUser('/me/collections');
  const list = await asViewer(user, (sql) => myCollections(sql, user.id));
  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Your collections</h1>
        <p className={k.lede}>
          Group screens, patterns and systems for a project. Keep them private or share them.
        </p>
      </header>
      <div style={{ display: 'grid', gap: 'var(--space-12)' }}>
        <section aria-labelledby="new-collection" className={k.card} style={{ maxWidth: 560 }}>
          <h2 id="new-collection" className={k.h2} style={{ marginBottom: 0 }}>
            New collection
          </h2>
          <CollectionForm />
        </section>
        <section aria-labelledby="mine">
          <h2 id="mine" className={k.h2}>
            {list.length
              ? `${list.length} ${list.length === 1 ? 'collection' : 'collections'}`
              : 'Collections'}
          </h2>
          {list.length ? (
            <ul className={t.list}>
              {list.map((c) => (
                <li key={c.id}>
                  <CollectionCard c={c} showOwner={false} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No collections yet">
              <p>Create one above, or press Collect on any screen or pattern.</p>
            </Empty>
          )}
        </section>
      </div>
    </div>
  );
}
