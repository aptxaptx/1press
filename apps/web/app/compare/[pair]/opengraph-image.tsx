import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { comparison, parsePair } from '@/lib/seo/compare';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ pair: string }> }) {
  const p = parsePair((await params).pair);
  const c = p ? await comparison(p[0], p[1]) : null;
  return ogCard({
    kicker: 'Compare',
    title: c ? `${c.a.name} vs ${c.b.name}` : 'Compare',
    detail: c ? `${c.rows.length} screens side by side.` : undefined,
  });
}
