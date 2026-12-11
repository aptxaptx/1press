import { asAnon, num } from '@/lib/community/db';
import { parseQuery } from './params';
import { searchLibrary, viewThumb, type ScreenCard } from './queries';

export interface FeaturedPattern {
  slug: string;
  title: string;
  summary: string | null;
  appName: string;
  appSlug: string;
  thumbUrl: string;
  firstWhy: string | null;
  pulls: number;
}

export interface AppChip {
  slug: string;
  name: string;
  screens: number;
}

export interface HomeData {
  featured: FeaturedPattern[];
  trending: ScreenCard[];
  apps: AppChip[];
  totals: { screens: number; patterns: number; apps: number };
}

export async function homeData(): Promise<HomeData> {
  const [featured, trending, rest] = await Promise.all([
    asAnon(
      (sql) => sql`
      select p.slug, p.title, p.summary, p.why->0->>'title' as first_why, a.name as app_name, a.slug as app_slug,
        coalesce(s.thumb_url, s.image_url) as thumb, coalesce(st.pulls, 0) as pulls
      from patterns p join screens s on s.id = p.screen_id join apps a on a.id = s.app_id
      left join item_stats st on st.item_type = 'pattern' and st.item_id = p.id
      where p.status = 'published'
      order by p.featured_at desc nulls last, p.rubric_avg desc nulls last, p.slug
      limit 3`,
    ),
    searchLibrary(parseQuery({ sort: 'trending' }), 8),
    asAnon(async (sql) => {
      const apps = await sql`
        select a.slug, a.name, count(l.id)::int as screens
        from apps a join library_pages l on l.app_id = a.id and l.theme = 'light'
        where a.status = 'published' group by a.id order by count(l.id) desc, a.name limit 24`;
      const [t] = await sql`select
        (select count(*) from screens where status = 'published')::int as screens,
        (select count(*) from patterns where status = 'published')::int as patterns,
        (select count(*) from apps where status = 'published')::int as apps`;
      return { apps, totals: t! };
    }),
  ]);
  return {
    featured: featured.map((r) => ({
      slug: String(r.slug),
      title: String(r.title),
      summary: (r.summary as string | null) ?? null,
      appName: String(r.app_name),
      appSlug: String(r.app_slug),
      thumbUrl: viewThumb(String(r.thumb)),
      firstWhy: (r.first_why as string | null) ?? null,
      pulls: num(r.pulls),
    })),
    trending: trending.items,
    apps: rest.apps
      .map((a) => ({ slug: String(a.slug), name: String(a.name), screens: num(a.screens) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    totals: {
      screens: num(rest.totals.screens),
      patterns: num(rest.totals.patterns),
      apps: num(rest.totals.apps),
    },
  };
}
