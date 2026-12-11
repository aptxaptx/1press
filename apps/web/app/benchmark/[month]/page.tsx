import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { monthName } from '@1press/taste/benchmark/report';
import { Headline, LeaderboardTables } from '@/components/benchmark/Leaderboard';
import s from '@/components/benchmark/benchmark.module.css';
import { getMonth, monthLeaderboard } from '@/lib/benchmark/store';
import { siteOrigin } from '@/lib/press/site';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

async function load(month: string) {
  if (!MONTH.test(month)) return null;
  const m = await getMonth(month);
  return m && m.status === 'closed' ? m : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ month: string }>;
}): Promise<Metadata> {
  const { month } = await params;
  const m = await load(month);
  if (!m) return { title: 'Not found · 1press', robots: { index: false } };
  return {
    title: `${m.title ?? `1press benchmark, ${monthName(month)}`} · 1press`,
    description: m.summary ?? undefined,
    alternates: { canonical: `/benchmark/${month}` },
    openGraph: {
      type: 'article',
      title: m.title ?? undefined,
      description: m.summary ?? undefined,
    },
  };
}

export default async function MonthReport({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  const m = await load(month);
  if (!m) notFound();
  const board = await monthLeaderboard(m);
  const origin = await siteOrigin();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: m.title,
    description: m.summary,
    datePublished: m.published_at?.toISOString(),
    author: { '@type': 'Organization', name: '1press', url: origin },
    publisher: { '@type': 'Organization', name: '1press', url: origin },
    mainEntityOfPage: `${origin}/benchmark/${month}`,
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Benchmark', item: `${origin}/benchmark` },
      {
        '@type': 'ListItem',
        position: 2,
        name: monthName(month),
        item: `${origin}/benchmark/${month}`,
      },
    ],
  };
  return (
    <main className={s.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, '\\u003c') }}
      />
      <nav aria-label="Breadcrumb" className={s.muted}>
        <Link className={s.link} href="/benchmark">
          Benchmark
        </Link>{' '}
        / {monthName(month)}
      </nav>
      <article>
        <header className={s.header} style={{ marginTop: 'var(--space-6)' }}>
          <h1 className={s.title}>{m.title}</h1>
          {m.published_at ? (
            <p className={s.muted}>
              Published{' '}
              <time dateTime={m.published_at.toISOString()}>
                {m.published_at.toISOString().slice(0, 10)}
              </time>
            </p>
          ) : null}
        </header>
        {board ? <Headline board={board} isPilot={m.is_pilot} /> : null}
        <div className={`${s.section} ${s.report}`}>{m.body}</div>
        {board ? (
          <div className={s.section}>
            <LeaderboardTables board={board} />
          </div>
        ) : null}
        <div className={s.actions}>
          <a className={s.secondary} href={`/benchmark/${month}/data.csv`} download>
            Download the raw votes (CSV)
          </a>
        </div>
      </article>
    </main>
  );
}
