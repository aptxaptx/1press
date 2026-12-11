import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { flowTypeHub, searchPhrase } from '@/lib/seo/hubs';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ flowType: string }> }) {
  const h = await flowTypeHub((await params).flowType);
  return ogCard({
    kicker: 'Flows',
    title: h ? `${h.flows.length} ${searchPhrase(h.term.name, 'flow_type')} examples` : 'Flows',
    detail: h?.topApps.length
      ? `Step by step, from ${h.topApps.slice(0, 4).join(', ')}.`
      : undefined,
  });
}
