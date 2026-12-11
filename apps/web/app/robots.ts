import type { MetadataRoute } from 'next';
import { PRIVATE_PATHS } from '@/lib/seo';
import { site } from '@/lib/site';

/** Section 25: public pages open; account, staff and API paths closed. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: [...PRIVATE_PATHS] }],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
