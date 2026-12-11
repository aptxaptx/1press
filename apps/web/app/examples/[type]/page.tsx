import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HubPage } from '@/components/seo/HubPage';
import { HubIntro } from '@/components/seo/HubIntro';
import { hubTerms, hubTitle, MIN_INDEXABLE, screenTypeHub, searchPhrase } from '@/lib/seo/hubs';

export const revalidate = 3600;
type Props = { params: Promise<{ type: string }> };

export async function generateStaticParams() {
  return (await hubTerms('screen_type')).map((t) => ({ type: t.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { type } = await params;
  const hub = await screenTypeHub(type);
  if (!hub) return { title: 'Not found', robots: { index: false } };
  const phrase = searchPhrase(hub.term.name);
  return {
    title: hubTitle(hub.total, phrase, hub.topApps),
    description: `Real ${phrase} designs from ${hub.topApps.slice(0, 4).join(', ') || 'great apps'}, each with why it works and a prompt your AI can follow. Updated as the Explorer captures new apps.`,
    alternates: { canonical: `/examples/${type}` },
    robots: hub.total < MIN_INDEXABLE ? { index: false, follow: true } : undefined,
  };
}

export default async function ScreenTypeHub({ params }: Props) {
  const { type } = await params;
  const hub = await screenTypeHub(type);
  if (!hub) notFound();
  const phrase = searchPhrase(hub.term.name);
  return (
    <HubPage
      crumbs={[
        { name: 'Library', href: '/library' },
        { name: `${hub.term.name} examples`, href: `/examples/${type}` },
      ]}
      title={`${hub.term.name} examples`}
      lede={`${hub.total} real ${phrase} designs${hub.topApps.length ? ` from ${hub.topApps.slice(0, 3).join(', ')} and more` : ''}. Open any one to see why it works and copy a prompt.`}
      intro={<HubIntro kind="examples" slug={type} />}
      items={hub.items}
      total={hub.total}
      libraryHref={`/library?type=${type}`}
      groups={[
        { title: `${hub.term.name} by category`, links: hub.categories },
        { title: 'Other screen types', links: hub.related },
      ]}
    />
  );
}
