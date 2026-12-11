import { isSitemapId, sitemapEntries, urlsetXml } from '@/lib/seo/sitemaps';

/** /sitemap/<id>.xml (P5-04). */
export const revalidate = 3600;

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const id = (await ctx.params).file.replace(/\.xml$/, '');
  if (!isSitemapId(id)) return new Response('Not found', { status: 404 });
  return new Response(urlsetXml(await sitemapEntries(id)), {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
}
