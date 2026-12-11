import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HubPage } from '@/components/seo/HubPage';
import { hubTerms, hubTitle, MIN_INDEXABLE, screenTypeHub, searchPhrase } from '@/lib/seo/hubs';

export const revalidate = 3600;
type Props = { params: Promise<{ type: string; category: string }> };

export async function generateStaticParams() {
  return (await hubTerms('category')).map((t) => ({ type: t.slug, category: t.category! }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { type, category } = await params;
  const hub = await screenTypeHub(type, category);
  if (!hub || !hub.category) return { title: 'Not found', robots: { index: false } };
  const phrase = `${hub.category.name.toLowerCase()} ${searchPhrase(hub.term.name)}`;
  return {
    title: hubTitle(hub.total, phrase, hub.topApps),
    description: `${hub.category.name} ${searchPhrase(hub.term.name)} designs from ${hub.topApps.slice(0, 4).join(', ') || 'real apps'}, with why each works and a prompt for your AI.`,
    alternates: { canonical: `/examples/${type}/${category}` },
    robots: hub.total < MIN_INDEXABLE ? { index: false, follow: true } : undefined,
  };
}

export default async function CategoryHub({ params }: Props) {
  const { type, category } = await params;
  const hub = await screenTypeHub(type, category);
  if (!hub || !hub.category) notFound();
  return (
    <HubPage
      crumbs={[
        { name: 'Library', href: '/library' },
        { name: `${hub.term.name} examples`, href: `/examples/${type}` },
        { name: hub.category.name, href: `/examples/${type}/${category}` },
      ]}
      title={`${hub.category.name} ${searchPhrase(hub.term.name)} examples`}
      lede={`${hub.total} ${searchPhrase(hub.term.name)} designs from ${hub.category.name.toLowerCase()} apps${hub.topApps.length ? ` like ${hub.topApps.slice(0, 3).join(', ')}` : ''}.`}
      items={hub.items}
      total={hub.total}
      libraryHref={`/library?type=${type}&category=${category}`}
      groups={[
        {
          title: `${hub.term.name} in other categories`,
          links: hub.categories.filter((c) => c.slug !== category),
        },
        { title: 'Other screen types', links: hub.related },
      ]}
    />
  );
}
