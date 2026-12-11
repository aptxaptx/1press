import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Crumbs } from '@/components/library/Crumbs';
import { canonicalPair, comparePairs, comparison, parsePair } from '@/lib/seo/compare';
import s from './compare.module.css';

export const revalidate = 3600;
type Props = { params: Promise<{ pair: string }> };

export async function generateStaticParams() {
  return (await comparePairs()).map((pair) => ({ pair }));
}

async function load(pair: string) {
  const p = parsePair(pair);
  if (!p) return null;
  return comparison(p[0], p[1]);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pair } = await params;
  const c = await load(pair);
  if (!c) return { title: 'Not found', robots: { index: false } };
  return {
    title: `${c.a.name} vs ${c.b.name} UI: ${c.rows.length} screen${c.rows.length === 1 ? '' : 's'} side by side`,
    description: `Compare how ${c.a.name} and ${c.b.name} design ${c.rows
      .slice(0, 3)
      .map((r) => r.typeName.toLowerCase())
      .join(', ')}${c.rows.length > 3 ? ' and more' : ''}, screen by screen.`,
    alternates: { canonical: `/compare/${canonicalPair(c.a.slug, c.b.slug)}` },
    robots: c.indexable ? undefined : { index: false, follow: true },
  };
}

export default async function ComparePage({ params }: Props) {
  const { pair } = await params;
  const c = await load(pair);
  if (!c) notFound();
  const canon = canonicalPair(c.a.slug, c.b.slug);
  if (canon !== pair) permanentRedirect(`/compare/${canon}`);
  return (
    <div className={s.page}>
      <Crumbs
        items={[
          { name: 'Library', href: '/library' },
          { name: `${c.a.name} vs ${c.b.name}`, href: `/compare/${canon}` },
        ]}
      />
      <h1 className={s.title}>
        {c.a.name} vs {c.b.name} UI
      </h1>
      <p className={s.lede}>
        The same screens from both apps, side by side. Open either to see why it works.
      </p>
      {c.rows.length ? (
        <div className={s.rows}>
          <div className={s.colHeads} aria-hidden="true">
            <span />
            <Link href={`/a/${c.a.slug}`}>{c.a.name}</Link>
            <Link href={`/a/${c.b.slug}`}>{c.b.name}</Link>
          </div>
          {c.rows.map((r) => (
            <section key={r.type} className={s.row} aria-labelledby={`t-${r.type}`}>
              <h2 id={`t-${r.type}`} className={s.h2}>
                <Link href={`/examples/${r.type}`}>{r.typeName}</Link>
              </h2>
              {[r.a, r.b].map((shot) => (
                <Link key={shot.id} href={`/screens/${shot.id}`} className={s.shot}>
                  <img src={shot.thumb} alt={shot.alt} width={640} height={400} loading="lazy" />
                </Link>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <p className={s.lede}>These apps share no captured screen types yet.</p>
      )}
      {c.flows.length ? (
        <section aria-labelledby="flows" className={s.flows}>
          <h2 id="flows" className={s.h2}>
            Flows in both
          </h2>
          <ul>
            {c.flows.map((f) => (
              <li key={f.type}>
                {f.typeName}: <Link href={`/flows/${f.a}`}>{c.a.name}</Link> and{' '}
                <Link href={`/flows/${f.b}`}>{c.b.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
