import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { getPattern } from '@/lib/library/items';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPattern((await params).slug);
  return ogCard({
    kicker: p ? `Pattern from ${p.app.name}` : 'Pattern',
    title: p?.title ?? 'Pattern not found',
    detail: p?.why[0] ? `Why it works: ${p.why[0].title}` : undefined,
  });
}
