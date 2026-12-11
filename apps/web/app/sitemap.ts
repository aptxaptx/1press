import type { MetadataRoute } from 'next';
import { db } from '@1press/db';
import { site } from '@/lib/site';

/**
 * Baseline sitemap (P1-33): static pages plus every published app, pattern, flow and public
 * system. Phase 5 splits it by type with image sitemaps.
 */
export const revalidate = 3600;

const STATIC = [
  '/',
  '/library',
  '/press',
  '/systems',
  '/learn',
  '/tools',
  '/benchmark',
  '/weekly',
  '/creators',
  '/standard',
  '/about',
  '/guidelines',
  '/featuring-log',
  '/terms',
  '/privacy',
  '/takedown',
  '/status',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const u = (p: string) => `${site.url}${p}`;
  const entries: MetadataRoute.Sitemap = STATIC.map((p) => ({ url: u(p) }));
  try {
    const rows = await db()<{ path: string; at: Date }[]>`
      -- Same thin-page rule as the app page's noindex: 6+ pages or at least one flow.
      select '/a/' || a.slug as path, a.updated_at as at from apps a
      where a.status = 'published' and (
        (select count(distinct coalesce(s.page_url, s.id::text)) from screens s
          where s.app_id = a.id and s.status = 'published') >= 6
        or exists (select 1 from flows f where f.app_id = a.id))
      union all
      select '/p/' || p.slug, p.updated_at from patterns p
        join screens sc on sc.id = p.screen_id and sc.status = 'published'
        join apps ap on ap.id = sc.app_id and ap.status = 'published'
      where p.status = 'published'
      union all
      select '/s/' || slug, updated_at from systems where status = 'published' and visibility = 'public'
      union all
      select '/flows/' || f.slug, f.updated_at from flows f
        join apps a on a.id = f.app_id and a.status = 'published'
      limit 45000`;
    for (const r of rows) entries.push({ url: u(r.path), lastModified: r.at });
  } catch {
    // Without a database the static pages still form a valid sitemap.
  }
  return entries;
}
