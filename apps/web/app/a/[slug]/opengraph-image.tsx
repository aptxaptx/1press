import { OG_SIZE, OG_TYPE, ogCard } from '@/lib/seo/og';
import { getAppPage } from '@/lib/library/apps';

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = '1press';
// Cards change only when their page does; serve them from cache between revalidations.
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getAppPage((await params).slug);
  return ogCard({
    kicker: 'App',
    title: d ? `${d.app.name} UI and design` : 'App not found',
    detail: d
      ? `${d.app.pageCount} pages and ${d.flows.length} flows, captured and credited.`
      : undefined,
  });
}
