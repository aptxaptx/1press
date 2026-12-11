import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionCard } from '@/components/community/CollectionCard';
import t from '@/components/community/collections.module.css';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { publicCollections } from '@/lib/community/collections';
import { asAnon } from '@/lib/community/db';

export const metadata: Metadata = {
  title: 'Collections',
  description: 'Public collections of real UI on 1press, put together by builders and designers.',
  alternates: { canonical: '/collections' },
};

export const revalidate = 300;

export default async function CollectionsPage() {
  const list = await asAnon((sql) => publicCollections(sql));
  return (
    <div className={k.page}>
      <header
        className={k.header}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
        }}
      >
        <div className={k.header} style={{ marginBottom: 0 }}>
          <h1 className={k.title}>Collections</h1>
          <p className={k.lede}>
            Screens, patterns and systems grouped by the people who use them. Public ones show here.
          </p>
        </div>
        <Link href="/me/collections" className={k.buttonSecondary}>
          Your collections
        </Link>
      </header>
      {list.length ? (
        <ul className={t.list}>
          {list.map((c) => (
            <li key={c.id}>
              <CollectionCard c={c} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No public collections yet">
          <p>
            Save screens and patterns into a collection from any card, then make it public.{' '}
            <Link href="/me/collections">Start one</Link>.
          </p>
        </Empty>
      )}
    </div>
  );
}
