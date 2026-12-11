import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { screenTypeHub, searchPhrase } from '@/lib/seo/hubs';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';

export default async function Image({
  params,
}: {
  params: Promise<{ type: string; category: string }>;
}) {
  const { type, category } = await params;
  const h = await screenTypeHub(type, category);
  return ogCard({
    kicker: h?.category?.name ?? 'Examples',
    title: h
      ? `${h.total} ${h.category?.name.toLowerCase() ?? ''} ${searchPhrase(h.term.name)} examples`
      : 'Examples',
    detail: h?.topApps.length ? `From ${h.topApps.slice(0, 4).join(', ')}.` : undefined,
  });
}
