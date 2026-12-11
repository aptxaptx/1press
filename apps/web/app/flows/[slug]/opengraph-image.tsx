import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { getFlowPage } from '@/lib/library/apps';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const f = await getFlowPage((await params).slug);
  return ogCard({
    kicker: f ? `Flow from ${f.app.name}` : 'Flow',
    title: f?.name ?? 'Flow not found',
    detail: f ? `${f.steps.length} steps, each with a note on its purpose.` : undefined,
  });
}
