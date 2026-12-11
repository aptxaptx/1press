/** /flows: every flow type in the library, linking to its hub. */
import type { Metadata } from 'next';
import Link from 'next/link';
import { flowTypeIndex, searchPhrase } from '@/lib/seo/hubs';
import s from './flows.module.css';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'UI flow examples: onboarding, sign up, checkout and more',
  description:
    'Step-by-step flows from real apps, grouped by type, with a note on what each step is for.',
  alternates: { canonical: '/flows' },
};

export default async function FlowsIndex() {
  const types = await flowTypeIndex();
  const total = types.reduce((n, t) => n + t.count, 0);
  return (
    <div className={s.page}>
      <header className={s.head}>
        <h1 className={s.title}>Flows</h1>
        <p className={s.lede}>
          {total > 0
            ? `${total.toLocaleString('en-US')} step-by-step flows from real apps, grouped by what they do.`
            : 'Step-by-step flows from real apps, grouped by what they do.'}
        </p>
      </header>
      {types.length > 0 ? (
        <ul className={s.list}>
          {types.map((t) => (
            <li key={t.slug}>
              <Link href={t.href} className={s.item}>
                <span className={s.name}>{searchPhrase(t.name, 'flow_type')}</span>
                <span className={s.meta}>
                  {t.count} {t.count === 1 ? 'flow' : 'flows'}
                  {t.apps.length > 0 && ` · ${t.apps.join(', ')}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.lede}>
          No flows yet. <Link href="/library">Browse the library</Link> instead.
        </p>
      )}
    </div>
  );
}
