/**
 * Split sitemaps (section 25, P5-04): /sitemap/<id>.xml, listed by the index at /sitemap.xml.
 * Each list uses the same indexability rules as the pages it lists, so a page is in exactly one
 * sitemap and is never noindex. Route handlers, not app/sitemap.ts: Next reserves /sitemap.xml
 * for the metadata file, which would clash with the index.
 */
import { db } from '@1press/db';
import { GLOSSARY, TRACKS } from '@1press/tools/learn/client';
import { allLessons, lessonHref } from '@/app/learn/_lib/data';
import { MIN_INDEXABLE } from '@/lib/seo/hubs';

/** The free tools under /tools (section 16); /check is the taste checker. */
const TOOL_IDS = [
  'color-palette',
  'contrast-checker',
  'type-scale',
  'spacing-radius',
  'icon-picker',
  'logo-starter',
  'screenshot-to-tokens',
  'taste-dna',
  'system-exporter',
] as const;
import { site } from '@/lib/site';

export const SITEMAPS = ['pages', 'apps', 'patterns', 'screens', 'hubs'] as const;
export type SitemapId = (typeof SITEMAPS)[number];

export function isSitemapId(v: string): v is SitemapId {
  return (SITEMAPS as readonly string[]).includes(v);
}

const abs = (p: string) => (/^https?:\/\//.test(p) ? p : `${site.url}${p}`);

const STATIC = [
  '/',
  '/library',
  '/flows',
  '/press',
  '/systems',
  '/learn',
  '/glossary',
  '/tools',
  '/benchmark',
  '/weekly',
  '/creators',
  '/collections',
  '/standard',
  '/about',
  '/guidelines',
  '/featuring-log',
  '/terms',
  '/privacy',
  '/takedown',
  '/status',
  '/check',
  '/dna',
];

type Row = { path: string; at: Date | null; image?: string | null };

export async function rows(id: SitemapId): Promise<Row[]> {
  const sql = db();
  switch (id) {
    case 'pages': {
      const lessons = allLessons();
      const learn: Row[] = [
        ...TRACKS.filter((t) => lessons.some((l) => l.track === t.slug)).map((t) => ({
          path: `/learn/${t.slug}`,
          at: null,
        })),
        ...lessons.map((l) => ({ path: lessonHref(l), at: null })),
        ...GLOSSARY.map((g) => ({ path: `/glossary/${g.slug}`, at: null })),
        ...TOOL_IDS.map((t) => ({ path: `/tools/${t}`, at: null })),
      ];
      const db_ = await sql<Row[]>`
        select '/weekly/' || slug as path, published_at as at from weekly_issues
          where published_at is not null and published_at <= now()
        union all
        select '/s/' || slug, updated_at from systems where status = 'published' and visibility = 'public'
        union all
        select '/@' || handle, updated_at from profiles
          where handle is not null and role in ('creator', 'curator', 'admin')
        union all
        select '/r/' || id, updated_at from presses where public and status = 'done'
        union all
        select '/dna/' || domain, coalesce(captured_at, updated_at) from taste_dna
          where status = 'done' or captured_at is not null`;
      return [...STATIC.map((path) => ({ path, at: null })), ...learn, ...db_];
    }
    case 'apps':
      return sql<Row[]>`
        select '/a/' || a.slug as path, a.updated_at as at, a.logo_url as image from apps a
        where a.status = 'published' and (
          (select count(distinct coalesce(s.page_url, s.id::text)) from screens s
            where s.app_id = a.id and s.status = 'published') >= ${MIN_INDEXABLE}
          or exists (select 1 from flows f where f.app_id = a.id))`;
    case 'patterns':
      return sql<Row[]>`
        select '/p/' || p.slug as path, p.updated_at as at, coalesce(sc.thumb_url, sc.image_url) as image
        from patterns p
        join screens sc on sc.id = p.screen_id and sc.status = 'published'
        join apps ap on ap.id = sc.app_id and ap.status = 'published'
        where p.status = 'published'`;
    case 'screens':
      return sql<Row[]>`
        select '/screens/' || l.id as path, l.captured_at as at, l.image_url as image
        from library_pages l join apps a on a.id = l.app_id and a.status = 'published'
        where l.status = 'published' and l.preferred
        order by l.captured_at desc limit 45000`;
    case 'hubs':
      return sql<Row[]>`
        select '/examples/' || l.screen_type as path, max(l.captured_at) as at from library_pages l
          where l.preferred and l.screen_type is not null and l.screen_type <> 'other'
          group by l.screen_type having count(*) >= ${MIN_INDEXABLE}
        union all
        select '/examples/' || l.screen_type || '/' || a.category, max(l.captured_at) from library_pages l
          join apps a on a.id = l.app_id
          where l.preferred and l.screen_type is not null and l.screen_type <> 'other' and a.category is not null
          group by l.screen_type, a.category having count(*) >= ${MIN_INDEXABLE}
        union all
        select '/ui-elements/' || e, max(l.captured_at) from library_pages l, unnest(l.ui_elements) e
          join taxonomy tx on tx.kind = 'ui_element' and tx.slug = e
          where l.preferred group by e having count(*) >= ${MIN_INDEXABLE}
        union all
        select '/flows/type/' || f.flow_type, max(f.updated_at) from flows f
          join apps a on a.id = f.app_id and a.status = 'published'
          where f.flow_type is not null group by f.flow_type having count(*) >= ${MIN_INDEXABLE}
        union all
        select '/flows/' || f.slug, f.updated_at from flows f
          join apps a on a.id = f.app_id and a.status = 'published'`;
  }
}

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  image?: string;
}

/** Absolute, de-duplicated entries for one sitemap. */
export async function sitemapEntries(id: SitemapId): Promise<SitemapEntry[]> {
  let list: Row[] = [];
  try {
    list = await rows(id);
  } catch {
    list = id === 'pages' ? STATIC.map((path) => ({ path, at: null })) : [];
  }
  const seen = new Set<string>();
  const out: SitemapEntry[] = [];
  for (const r of list) {
    if (seen.has(r.path)) continue;
    seen.add(r.path);
    out.push({
      url: abs(r.path),
      ...(r.at ? { lastModified: new Date(r.at) } : {}),
      ...(r.image ? { image: abs(r.image) } : {}),
    });
  }
  return out;
}

const xmlEscape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

export function urlsetXml(entries: SitemapEntry[]): string {
  const items = entries
    .map(
      (e) =>
        `  <url><loc>${xmlEscape(e.url)}</loc>${e.lastModified ? `<lastmod>${e.lastModified.toISOString()}</lastmod>` : ''}${e.image ? `<image:image><image:loc>${xmlEscape(e.image)}</image:loc></image:image>` : ''}</url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${items}
</urlset>
`;
}

export function indexXml(now = new Date()): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAPS.map((id) => `  <sitemap><loc>${site.url}/sitemap/${id}.xml</loc><lastmod>${now.toISOString()}</lastmod></sitemap>`).join('\n')}
</sitemapindex>
`;
}
