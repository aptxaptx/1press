import type { Metadata } from 'next';
import Link from 'next/link';
import { as, userClaims } from '@1press/db';
import { requireUser } from '@/lib/auth';
import { resolveItems, itemKey } from '@/lib/community/items';
import { ItemTile, TileGrid } from '@/components/community/ItemTile';
import { SaveButton } from '@/components/community/SaveButton';
import type { SocialItemType } from '@/components/community/SocialToggle';

const SAVABLE = new Set<string>(['screen', 'pattern', 'system', 'flow', 'collection']);
const savable = (t: string): t is SocialItemType => SAVABLE.has(t);
import { AccountNav } from '../AccountNav';
import s from '../account.module.css';

export const metadata: Metadata = { title: 'Saved', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function SavedPage() {
  const user = await requireUser('/me/saved');
  const cards = await as(userClaims(user.id), async (sql) => {
    const saves = await sql<{ item_type: string; item_id: string }[]>`
      select item_type, item_id from saves where user_id = ${user.id}
      order by created_at desc limit 200`;
    const refs = saves.map((r) => ({ type: r.item_type, id: r.item_id }));
    const map = await resolveItems(sql, refs);
    return refs.map((r) => map.get(itemKey(r))).filter((c) => c !== undefined);
  });
  return (
    <div className={s.layout}>
      <AccountNav current="/me/saved" role={user.role} />
      <div className={s.main}>
        <header className={s.header}>
          <h1 className={s.title}>Saved</h1>
          <p className={s.lede}>Screens, patterns and systems you kept, newest first.</p>
        </header>
        {cards.length ? (
          <TileGrid label="Saved items">
            {cards.map((card) => (
              <li key={itemKey(card)}>
                <ItemTile
                  card={card}
                  actions={
                    savable(card.type) ? (
                      <SaveButton
                        itemType={card.type}
                        itemId={card.id}
                        initial
                        count={0}
                        showCount={false}
                        signedIn
                        label={card.title}
                      />
                    ) : null
                  }
                />
              </li>
            ))}
          </TileGrid>
        ) : (
          <div className={s.panel}>
            <h2>Nothing saved yet</h2>
            <p className={s.muted}>
              Press Save on any screen or pattern and it lands here.{' '}
              <Link href="/library">Browse the library</Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
