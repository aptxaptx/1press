import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HubPage } from '@/components/seo/HubPage';
import { HubIntro } from '@/components/seo/HubIntro';
import { flowTypeHub, hubTerms, hubTitle, MIN_INDEXABLE, searchPhrase } from '@/lib/seo/hubs';
import s from '@/components/seo/HubPage.module.css';
import f from './flowhub.module.css';

export const revalidate = 3600;
type Props = { params: Promise<{ flowType: string }> };

export async function generateStaticParams() {
  return (await hubTerms('flow_type')).map((t) => ({ flowType: t.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { flowType } = await params;
  const hub = await flowTypeHub(flowType);
  if (!hub) return { title: 'Not found', robots: { index: false } };
  const phrase = searchPhrase(hub.term.name, 'flow_type');
  return {
    title: hubTitle(hub.flows.length, phrase, hub.topApps),
    description: `Step-by-step ${phrase} examples from ${hub.topApps.slice(0, 4).join(', ') || 'real apps'}, with a note on what each step is for.`,
    alternates: { canonical: `/flows/type/${flowType}` },
    robots: hub.flows.length < MIN_INDEXABLE ? { index: false, follow: true } : undefined,
  };
}

export default async function FlowTypeHub({ params }: Props) {
  const { flowType } = await params;
  const hub = await flowTypeHub(flowType);
  if (!hub) notFound();
  const phrase = searchPhrase(hub.term.name, 'flow_type');
  return (
    <HubPage
      crumbs={[
        { name: 'Library', href: '/library' },
        { name: `${hub.term.name} flows`, href: `/flows/type/${flowType}` },
      ]}
      title={`${hub.term.name} flow examples`}
      lede={`${hub.flows.length} ${phrase}${hub.flows.length === 1 ? '' : 's'} captured step by step${hub.topApps.length ? ` from ${hub.topApps.slice(0, 3).join(', ')}` : ''}.`}
      intro={<HubIntro kind="flows" slug={flowType} />}
      groups={[{ title: 'Other flow types', links: hub.related }]}
      listUrls={hub.flows.map((fl) => `/flows/${fl.slug}`)}
    >
      <ul className={`${s.narrow} ${f.list}`}>
        {hub.flows.map((fl) => (
          <li key={fl.slug}>
            <Link href={`/flows/${fl.slug}`} className={f.card}>
              <span className={f.strip}>
                {fl.thumbs.map((t, i) => (
                  <img
                    key={t + i}
                    src={t}
                    alt={i === 0 ? fl.alt : `${fl.appName} ${fl.name}, step ${i + 1}`}
                    width={320}
                    height={200}
                    loading={i === 0 ? 'eager' : 'lazy'}
                  />
                ))}
              </span>
              <span className={f.name}>{fl.name}</span>
              <span className={f.meta}>
                {fl.appName} · {fl.steps} steps
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HubPage>
  );
}
