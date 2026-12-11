import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { getScreen } from '@/lib/library/items';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const s = await getScreen((await params).id);
  return ogCard({
    kicker: s ? `${s.app.name} · ${s.platform}` : 'Screen',
    title: s?.title ?? 'Screen not found',
    detail: s?.summary ?? s?.altText,
  });
}
