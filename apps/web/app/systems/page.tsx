import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { asAnon } from '@/lib/community/db';
import { LIST_SOURCES, isListSource, listSystems, type ListSource } from '@/lib/community/systems';
import s from './systems.module.css';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const SOURCE_NAME: Record<string, string> = {
  explorer: 'From a real app',
  creator: 'By a creator',
  fork: 'Fork',
  brand: 'Brand builder',
  tool: 'Made with tools',
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams;
  const filtered = isListSource(sp.source);
  return {
    title: 'Design systems to pull into your product',
    description:
      'Design systems from real apps and creators: colors, type, spacing and a master prompt. Pull one into Claude, Cursor or your repo in one press.',
    alternates: { canonical: '/systems' },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function SystemsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const source: ListSource | undefined = isListSource(sp.source) ? sp.source : undefined;
  const systems = await asAnon((sql) => listSystems(sql, source));
  const filters = [{ id: undefined, label: 'All' }, ...LIST_SOURCES];

  return (
    <div className={k.page}>
      <header className={s.top}>
        <div className={k.header} style={{ marginBottom: 0 }}>
          <h1 className={k.title}>Design systems</h1>
          <p className={k.lede}>
            Tokens, components, rules and one master prompt. Pull a system into your AI tool or
            export it to your repo. Every pull credits whoever made it.
          </p>
        </div>
        <Link className={k.buttonSecondary} href="/studio/systems">
          Publish a system
        </Link>
      </header>

      <nav aria-label="Filter by source" className={s.filters}>
        {filters.map((f) => {
          const active = f.id === source;
          return (
            <Link
              key={f.label}
              href={f.id ? `/systems?source=${f.id}` : '/systems'}
              className={active ? s.filterActive : s.filter}
              aria-current={active ? 'page' : undefined}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>

      {systems.length === 0 ? (
        <Empty title={source ? 'Nothing here yet' : 'No design systems yet'}>
          <p>
            {source === 'fork'
              ? 'Public forks show here once curators approve them.'
              : 'The Explorer and creators publish systems here as they pass review.'}
          </p>
          {source ? (
            <Link className={k.buttonSecondary} href="/systems">
              See all systems
            </Link>
          ) : null}
        </Empty>
      ) : (
        <ul className={s.grid}>
          {systems.map((sys) => (
            <li key={sys.slug} className={s.item}>
              <article className={s.card}>
                <div className={s.palette} aria-hidden="true">
                  {sys.swatches.map((c, i) => (
                    <span key={`${c}-${i}`} style={{ background: c }} />
                  ))}
                </div>
                <div className={s.cardBody}>
                  <h2 className={s.name}>
                    <Link href={`/s/${sys.slug}`} className={s.cardLink}>
                      {sys.name}
                    </Link>
                  </h2>
                  {sys.description ? <p className={s.desc}>{sys.description}</p> : null}
                  <p className={s.meta}>
                    <span>{sys.creditLabel}</span>
                    <span>
                      {SOURCE_NAME[sys.source] ?? sys.source}
                      {sys.version ? ` · v${sys.version}` : ''} ·{' '}
                      {sys.pulls.toLocaleString('en-US')} {sys.pulls === 1 ? 'pull' : 'pulls'}
                    </span>
                  </p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
