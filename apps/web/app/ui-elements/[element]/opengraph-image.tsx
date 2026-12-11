import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { elementHub } from '@/lib/seo/hubs';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ element: string }> }) {
  const h = await elementHub((await params).element);
  return ogCard({
    kicker: 'UI element',
    title: h ? `${h.total} ${h.term.name.toLowerCase()} examples` : 'UI element',
    detail: h?.topApps.length ? `How ${h.topApps.slice(0, 3).join(', ')} design it.` : undefined,
  });
}
