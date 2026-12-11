import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isUuid } from '@1press/community/social';
import { AddToCollection } from '@/components/community/AddToCollection';
import { Comments } from '@/components/community/Comments';
import { Empty } from '@/components/community/Empty';
import { ItemTile, TileGrid } from '@/components/community/ItemTile';
import k from '@/components/community/kit.module.css';
import { SaveButton } from '@/components/community/SaveButton';
import { VoteButton } from '@/components/community/VoteButton';
import { collectionById } from '@/lib/community/collections';
import { asAnon, asViewer } from '@/lib/community/db';
import { socialState } from '@/lib/community/items';
import { currentUser } from '@/lib/community/session';
import { CollectionForm } from '../../me/collections/CollectionForm';
import { CollectionItems } from './CollectionItems';
import { DeleteCollection } from './DeleteCollection';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: 'Collection not found', robots: { index: false } };
  const found = await asAnon((sql) => collectionById(sql, id));
  if (!found) return { title: 'Collection', robots: { index: false } };
  const { collection: c } = found;
  return {
    title: `${c.title}, a collection by ${c.ownerName}`,
    description:
      c.description ??
      `${c.items} screens, patterns and systems collected by ${c.ownerName} on 1press.`,
    alternates: { canonical: `/collections/${c.id}` },
    // Thin collections stay out of the index (section 25: fewer than 6 items).
    robots: c.items < 6 ? { index: false } : undefined,
  };
}

export default async function CollectionPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const viewer = await currentUser();
  const found = await asViewer(viewer, (sql) => collectionById(sql, id));
  if (!found) notFound();
  const { collection: c, entries } = found;
  const owner = viewer?.id === c.ownerId;
  const path = `/collections/${c.id}`;
  const visible = entries.filter((e) => e.card);
  const social = await asViewer(viewer, (sql) =>
    socialState(
      sql,
      [{ type: 'collection', id: c.id }, ...visible.map((e) => ({ type: e.type, id: e.id }))],
      viewer?.id ?? null,
    ),
  );
  const own = social.get(`collection:${c.id}`)!;

  return (
    <div className={k.page}>
      <nav
        aria-label="Breadcrumb"
        className={`${k.small} ${k.muted}`}
        style={{ marginBottom: 'var(--space-4)' }}
      >
        <Link href="/collections">Collections</Link> / <span aria-current="page">{c.title}</span>
      </nav>
      <header className={k.header}>
        <h1 className={k.title}>{c.title}</h1>
        {c.description ? <p className={k.lede}>{c.description}</p> : null}
        <p className={k.muted}>
          {c.items} {c.items === 1 ? 'item' : 'items'} · by{' '}
          {c.ownerHandle ? <Link href={`/@${c.ownerHandle}`}>{c.ownerName}</Link> : c.ownerName}
          {c.visibility === 'private' ? ' · Private, only you can see it' : ''}
        </p>
        {!owner && c.visibility === 'public' ? (
          <div className={k.row}>
            <SaveButton
              itemType="collection"
              itemId={c.id}
              initial={own.saved}
              count={own.saves}
              signedIn={Boolean(viewer)}
            />
            <VoteButton
              itemType="collection"
              itemId={c.id}
              initial={own.voted}
              count={own.votes}
              signedIn={Boolean(viewer)}
            />
          </div>
        ) : null}
      </header>

      {owner ? (
        <div style={{ display: 'grid', gap: 'var(--space-12)' }}>
          <section aria-labelledby="order">
            <h2 id="order" className={k.h2}>
              Items
            </h2>
            {entries.length ? (
              <CollectionItems
                collectionId={c.id}
                initial={entries.map((e) => ({
                  type: e.type,
                  id: e.id,
                  title: e.card?.title ?? 'Item no longer available',
                  href: e.card?.href ?? null,
                  label: e.card?.label ?? 'Item',
                  imageUrl: e.card?.imageUrl ?? null,
                }))}
              />
            ) : (
              <Empty title="This collection is empty">
                <p>
                  Press Collect on any screen, pattern or system in the{' '}
                  <Link href="/library">library</Link> to add it here.
                </p>
              </Empty>
            )}
          </section>
          <section aria-labelledby="settings" className={k.card} style={{ maxWidth: 560 }}>
            <h2 id="settings" className={k.h2} style={{ marginBottom: 0 }}>
              Settings
            </h2>
            <CollectionForm
              initial={{
                id: c.id,
                title: c.title,
                description: c.description,
                visibility: c.visibility,
              }}
            />
            <DeleteCollection id={c.id} title={c.title} />
          </section>
        </div>
      ) : visible.length ? (
        <TileGrid label="Items in this collection">
          {visible.map((e) => {
            const st = social.get(`${e.type}:${e.id}`)!;
            const type = e.type as 'screen' | 'pattern' | 'system' | 'flow';
            return (
              <li key={`${e.type}:${e.id}`}>
                <ItemTile
                  card={e.card!}
                  actions={
                    <>
                      <SaveButton
                        itemType={type}
                        itemId={e.id}
                        initial={st.saved}
                        count={st.saves}
                        signedIn={Boolean(viewer)}
                        label={e.card!.title}
                      />
                      <VoteButton
                        itemType={type}
                        itemId={e.id}
                        initial={st.voted}
                        count={st.votes}
                        signedIn={Boolean(viewer)}
                        label={e.card!.title}
                      />
                      <AddToCollection
                        itemType={type}
                        itemId={e.id}
                        signedIn={Boolean(viewer)}
                        label={e.card!.title}
                      />
                    </>
                  }
                />
              </li>
            );
          })}
        </TileGrid>
      ) : (
        <Empty title="Nothing here yet" />
      )}

      {c.visibility === 'public' ? (
        <Comments itemType="collection" itemId={c.id} viewer={viewer} path={path} />
      ) : null}
    </div>
  );
}
