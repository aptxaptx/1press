import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { screenTypeHub, searchPhrase } from '@/lib/seo/hubs';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ type: string }> }) {
  const h = await screenTypeHub((await params).type);
  return ogCard({
    kicker: 'Examples',
    title: h ? `${h.total} ${searchPhrase(h.term.name)} examples` : 'Examples',
    detail: h?.topApps.length ? `From ${h.topApps.slice(0, 4).join(', ')} and more.` : undefined,
  });
}
