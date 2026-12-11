import type { Metadata } from 'next';
import Link from 'next/link';
import { ITEM_LABELS } from '@1press/community/social';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asAnon } from '@/lib/community/db';
import { resolveItems } from '@/lib/community/items';

export const metadata: Metadata = {
  title: 'Featuring log',
  description:
    'Every featuring decision on 1press, in public: what was featured or unfeatured, when, and by which curator.',
  alternates: { canonical: '/featuring-log' },
};

export const revalidate = 300;

const ACTIONS: Record<string, string> = {
  featured: 'Featured',
  unfeatured: 'Unfeatured',
  approved: 'Approved',
  rejected: 'Rejected',
};

export default async function FeaturingLogPage() {
  const { rows, cards } = await asAnon(async (sql) => {
    const rows = await sql<Record<string, unknown>[]>`
      select l.id, l.item_type, l.item_id, l.action, l.reason, l.created_at, p.handle, coalesce(p.name, p.handle) as curator
      from featuring_log l left join profiles p on p.id = l.curator_id
      order by l.created_at desc limit 200`;
    const cards = await resolveItems(
      sql,
      rows.map((r) => ({ type: String(r.item_type), id: String(r.item_id) })),
    );
    return { rows, cards };
  });
  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Featuring log</h1>
        <p className={k.lede}>
          Every featuring decision, in public. Curators feature work against the{' '}
          <Link href="/standard">taste standard</Link>, not popularity (
          <Link href="/guidelines#featuring">how it works</Link>).
        </p>
      </header>
      {rows.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table className={k.table}>
            <caption className={k.visuallyHidden}>Featuring decisions, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Decision</th>
                <th scope="col">Item</th>
                <th scope="col">Curator</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const card = cards.get(`${String(r.item_type)}:${String(r.item_id)}`);
                const at = new Date(r.created_at as string);
                return (
                  <tr key={String(r.id)}>
                    <td>
                      <time dateTime={at.toISOString()}>
                        {at.toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })}
                      </time>
                    </td>
                    <td>{ACTIONS[String(r.action)] ?? String(r.action)}</td>
                    <td>
                      {card ? (
                        <Link href={card.href}>{card.title}</Link>
                      ) : (
                        `${ITEM_LABELS[String(r.item_type)] ?? 'Item'} (no longer public)`
                      )}
                    </td>
                    <td>
                      {r.handle ? (
                        <Link href={`/@${String(r.handle)}`}>{String(r.curator)}</Link>
                      ) : (
                        'Curator'
                      )}
                    </td>
                    <td>{(r.reason as string | null) ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No decisions yet">
          <p>The first featured patterns will be logged here.</p>
        </Empty>
      )}
    </div>
  );
}
