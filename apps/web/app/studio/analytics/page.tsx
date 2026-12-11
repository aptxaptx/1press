import type { Metadata } from 'next';
import Link from 'next/link';
import { formatCount, type CreatorAnalytics } from '@1press/community';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asViewer, num } from '@/lib/community/db';
import { isCreator, isCurator, requireUser } from '@/lib/community/session';
import { StudioTabs } from '../StudioTabs';
import s from './analytics.module.css';
import { PullsChart, SOURCE_LABEL } from './PullsChart';

export const metadata: Metadata = { title: 'Analytics', robots: { index: false } };

const RANGES = [7, 30, 90] as const;

type Props = { searchParams: Promise<{ days?: string }> };

type Analytics = CreatorAnalytics & { followers: number; saves: number };

export default async function AnalyticsPage({ searchParams }: Props) {
  const user = await requireUser('/studio/analytics');
  const { days: raw } = await searchParams;
  const days = RANGES.find((r) => String(r) === raw) ?? 30;

  const { data, titles } = await asViewer(user, async (sql) => {
    const [row] = await sql<{ a: Analytics }[]>`select creator_analytics(${days}, 10) as a`;
    const a = row!.a;
    const ids = a.topItems.map((t) => t.itemId);
    const names = ids.length
      ? await sql<{ id: string; title: string; href: string }[]>`
          select id::text, title, '/p/' || slug as href from patterns where id::text = any (${ids})
          union all select id::text, name, '/s/' || slug from systems where id::text = any (${ids})
          union all select s.id::text, coalesce(s.title, a.name), '/screens/' || s.id from screens s
            join apps a on a.id = s.app_id where s.id::text = any (${ids})
          union all select id::text, name, '/flows/' || id from flows where id::text = any (${ids})`
      : [];
    return { data: a, titles: new Map(names.map((n) => [n.id, n])) };
  });

  const stats = [
    { label: `Pulls, last ${days} days`, value: num(data.totals.all) },
    { label: 'Pulls, all time', value: num(data.allTime) },
    { label: 'Saves', value: num(data.saves) },
    { label: 'Followers', value: num(data.followers) },
  ];

  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Analytics</h1>
        <p className={k.lede}>
          Every number comes from the pulls table: one row per copy, MCP call, API call or export
          that credits you.
        </p>
      </header>
      <StudioTabs current="/studio/analytics" curator={isCurator(user)} />

      <nav className={s.ranges} aria-label="Date range" style={{ marginBottom: 'var(--space-6)' }}>
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/studio/analytics?days=${r}`}
            className={r === days ? k.button : k.buttonSecondary}
            aria-current={r === days ? 'page' : undefined}
          >
            {r} days
          </Link>
        ))}
      </nav>

      <ul className={s.stats}>
        {stats.map((st) => (
          <li key={st.label} className={k.stat}>
            <span className={k.statValue}>{formatCount(st.value)}</span>
            <span className={k.statLabel}>{st.label}</span>
          </li>
        ))}
      </ul>

      {data.allTime === 0 && !isCreator(user) ? (
        <Empty title="Nothing credits you yet">
          <p>Publish as a creator, or claim an app you made, and pulls show up here.</p>
          <Link className={k.button} href="/creators/apply">
            Apply to be a creator
          </Link>
        </Empty>
      ) : (
        <>
          <section aria-labelledby="over-time">
            <h2 id="over-time" className={k.h2}>
              Pulls over time
            </h2>
            <PullsChart
              series={data.series.map((d) => ({
                ...d,
                copy: num(d.copy),
                mcp: num(d.mcp),
                api: num(d.api),
                export: num(d.export),
                ai_app: num(d.ai_app),
                total: num(d.total),
              }))}
            />
          </section>

          <div className={`${s.cols} ${k.section}`}>
            <section aria-labelledby="top">
              <h2 id="top" className={k.h2}>
                Top items
              </h2>
              {data.topItems.length === 0 ? (
                <p className={k.muted}>No pulls in this range.</p>
              ) : (
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      <th scope="col">Type</th>
                      <th scope="col">Pulls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topItems.map((t) => {
                      const n = titles.get(t.itemId);
                      return (
                        <tr key={`${t.itemType}-${t.itemId}`}>
                          <td>
                            {n ? (
                              <Link href={n.href}>{n.title}</Link>
                            ) : (
                              <span className={k.muted}>Unpublished item</span>
                            )}
                          </td>
                          <td>{t.itemType}</td>
                          <td>{formatCount(num(t.pulls))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>

            <section aria-labelledby="where">
              <h2 id="where" className={k.h2}>
                Where your taste is used
              </h2>
              {data.clients.length === 0 ? (
                <p className={k.muted}>No pulls in this range.</p>
              ) : (
                <table className={k.table}>
                  <thead>
                    <tr>
                      <th scope="col">App or tool</th>
                      <th scope="col">Pulls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.clients.map((c) => (
                      <tr key={c.client}>
                        <td>{c.client === 'unknown' ? 'Website and unknown clients' : c.client}</td>
                        <td>{formatCount(num(c.pulls))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <h3
                className={k.h2}
                style={{ fontSize: 'var(--text-3)', marginTop: 'var(--space-8)' }}
              >
                By source
              </h3>
              <table className={k.table}>
                <tbody>
                  {(Object.keys(SOURCE_LABEL) as (keyof typeof SOURCE_LABEL)[]).map((src) => (
                    <tr key={src}>
                      <td>{SOURCE_LABEL[src]}</td>
                      <td>{formatCount(num(data.totals[src]))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
