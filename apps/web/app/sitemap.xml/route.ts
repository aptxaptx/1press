import { indexXml } from '@/lib/seo/sitemaps';

/** Sitemap index (P5-04). */
export const revalidate = 3600;

export function GET() {
  return new Response(indexXml(), {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
}
