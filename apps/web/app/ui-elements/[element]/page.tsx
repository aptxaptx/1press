import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HubPage } from '@/components/seo/HubPage';
import { HubIntro } from '@/components/seo/HubIntro';
import { ElementCrops } from '@/components/seo/ElementCrops';
import { elementCrops, elementHub, hubTerms, hubTitle, MIN_INDEXABLE } from '@/lib/seo/hubs';

export const revalidate = 3600;
type Props = { params: Promise<{ element: string }> };

export async function generateStaticParams() {
  return (await hubTerms('ui_element')).map((t) => ({ element: t.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { element } = await params;
  const hub = await elementHub(element);
  if (!hub) return { title: 'Not found', robots: { index: false } };
  const name = hub.term.name.toLowerCase();
  return {
    title: hubTitle(hub.total, `${name} UI`, hub.topApps),
    description: `How real apps design the ${name}: ${hub.total} screens from ${hub.topApps.slice(0, 4).join(', ') || 'great products'}, each with tokens and a prompt for your AI.`,
    alternates: { canonical: `/ui-elements/${element}` },
    robots: hub.total < MIN_INDEXABLE ? { index: false, follow: true } : undefined,
  };
}

export default async function ElementHub({ params }: Props) {
  const { element } = await params;
  const [hub, crops] = await Promise.all([elementHub(element), elementCrops(element)]);
  if (!hub) notFound();
  return (
    <HubPage
      crumbs={[
        { name: 'Library', href: '/library' },
        { name: `${hub.term.name} examples`, href: `/ui-elements/${element}` },
      ]}
      title={`${hub.term.name} UI examples`}
      lede={`${hub.total} screens with a ${hub.term.name.toLowerCase()}${hub.topApps.length ? `, from ${hub.topApps.slice(0, 3).join(', ')} and more` : ''}.`}
      intro={<HubIntro kind="ui-elements" slug={element} />}
      items={hub.items}
      total={hub.total}
      libraryHref={`/library?element=${element}`}
      groups={[{ title: 'Often found with', links: hub.related }]}
    >
      <ElementCrops name={hub.term.name} crops={crops} />
    </HubPage>
  );
}
