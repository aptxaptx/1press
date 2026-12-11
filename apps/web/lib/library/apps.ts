import type { Sql } from '@1press/db';
import { asAnon, num } from '@/lib/community/db';
import { viewThumb, type ScreenCard } from './queries';

const PLATFORM: Record<string, string> = { web: 'Web', ios: 'iOS', android: 'Android' };
export const platformLabel = (p: string) => PLATFORM[p] ?? p;

export const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export interface AppInfo {
  id: string;
  slug: string;
  name: string;
  url: string;
  description: string | null;
  category: string | null;
  categoryName: string | null;
  platforms: string[];
  logoUrl: string | null;
  creditName: string;
  creditUrl: string;
  /** True when every published screen came from the Explorer. */
  autoCaptured: boolean;
  screenCount: number;
  pageCount: number;
  lastCaptured: Date | null;
}

export interface FlowSummary {
  slug: string;
  name: string;
  flowType: string;
  flowTypeName: string;
  steps: number;
  thumbs: { url: string; alt: string }[];
}

export interface PatternSummary {
  slug: string;
  title: string;
  summary: string | null;
  thumbUrl: string;
  alt: string;
  featured: boolean;
}

export interface SystemSummary {
  capturedAt: Date;
  palette: { hex: string; role: string }[];
  fonts: { role: string; family: string }[];
  typeScale: number[];
  weights: number[];
  radius: number[];
  spacing: number[];
  /** A published 1press system extracted from this app, if one exists. */
  systemSlug: string | null;
}

export interface AppPage {
  app: AppInfo;
  screens: ScreenCard[];
  flows: FlowSummary[];
  patterns: PatternSummary[];
  system: SystemSummary | null;
  versionCount: number;
}

const HEX = /^#[0-9a-f]{3,8}$/i;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const nums = (v: unknown): number[] =>
  arr(v)
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x) && x > 0);

/** Read the Explorer's design_system jsonb defensively: keep only what is well-formed. */
export function summarizeSystem(ds: unknown): Omit<SystemSummary, 'capturedAt' | 'systemSlug'> {
  const d = (ds && typeof ds === 'object' ? ds : {}) as Record<string, unknown>;
  const palette = arr(d.palette)
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      return { hex: String(o.hex ?? '').toLowerCase(), role: String(o.role ?? 'other') };
    })
    .filter((p) => HEX.test(p.hex))
    .filter((p, i, all) => all.findIndex((q) => q.hex === p.hex) === i)
    .slice(0, 10);
  const fonts: { role: string; family: string }[] = [];
  for (const f of arr(d.fonts)) {
    const o = (f ?? {}) as Record<string, unknown>;
    const family = typeof o.family === 'string' ? o.family.trim() : '';
    const role = typeof o.role === 'string' ? o.role : 'body';
    // One family per role: the first (most used) wins.
    if (family && !fonts.some((x) => x.role === role)) fonts.push({ role, family });
  }
  const typeScale = [
    ...new Set(
      arr(d.typeScale)
        .map((t) => Number((t as Record<string, unknown> | null)?.size ?? t))
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  ].sort((a, b) => a - b);
  const spacingRaw = (d.spacing ?? {}) as Record<string, unknown>;
  return {
    palette,
    fonts,
    typeScale,
    weights: [...new Set(nums(d.weights))].sort((a, b) => a - b),
    radius: [...new Set(nums(d.radius).filter((r) => r < 1000))].sort((a, b) => a - b),
    spacing: [...new Set(nums(Array.isArray(d.spacing) ? d.spacing : spacingRaw.values))].sort(
      (a, b) => a - b,
    ),
  };
}

function hasSystem(s: Omit<SystemSummary, 'capturedAt' | 'systemSlug'>): boolean {
  return s.palette.length > 0 || s.fonts.length > 0 || s.typeScale.length > 0;
}

async function appRow(sql: Sql, slug: string): Promise<AppInfo | null> {
  const [r] = await sql`
    select a.id, a.slug, a.name, a.url, a.description, a.category, a.platforms, a.logo_url,
      a.credit_name, a.credit_url, t.name as category_name,
      (select count(*) from screens s where s.app_id = a.id) as screen_count,
      (select count(distinct coalesce(s.page_url, s.id::text)) from screens s where s.app_id = a.id)
        as page_count,
      (select count(*) from screens s where s.app_id = a.id and s.source <> 'explorer') as manual,
      (select max(s.captured_at) from screens s where s.app_id = a.id) as last_captured
    from apps a
    left join taxonomy t on t.kind = 'category' and t.slug = a.category
    where a.slug = ${slug} and a.status = 'published'`;
  if (!r) return null;
  const screenCount = num(r.screen_count);
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    url: String(r.url),
    description: (r.description as string | null) ?? null,
    category: (r.category as string | null) ?? null,
    categoryName: (r.category_name as string | null) ?? null,
    platforms: (r.platforms as string[] | null) ?? [],
    logoUrl: (r.logo_url as string | null) ?? null,
    creditName: String(r.credit_name),
    creditUrl: String(r.credit_url),
    autoCaptured: screenCount > 0 && num(r.manual) === 0,
    screenCount,
    pageCount: num(r.page_count),
    lastCaptured: (r.last_captured as Date | null) ?? null,
  };
}

/** Everything on /a/[slug]. Null when the app is unknown or not published. */
export function getAppPage(slug: string): Promise<AppPage | null> {
  return asAnon(async (sql) => {
    const app = await appRow(sql, slug);
    if (!app) return null;
    const [screens, flows, patterns, versions, systems] = await Promise.all([
      // One card per captured page; the light capture when there is one.
      sql`
        select * from (
          select distinct on (coalesce(l.page_url, l.id::text))
            l.id, l.title, l.screen_type, l.platform, l.theme, l.thumb_url, l.image_url,
            l.blur_data_url, l.width, l.height, l.alt_text, l.page_url, l.taste_score,
            coalesce(st.pulls, 0) as pulls
          from library_pages l
          left join item_stats st on st.item_type = 'screen' and st.item_id = l.id
          where l.app_id = ${app.id}
          order by coalesce(l.page_url, l.id::text), (l.theme = 'light') desc
        ) p
        order by (p.screen_type = 'home') desc nulls last, p.taste_score desc nulls last, p.page_url`,
      sql`
        select f.slug, f.name, f.flow_type, cardinality(f.screen_ids) as steps,
          coalesce(t.name, initcap(replace(f.flow_type, '-', ' '))) as flow_type_name,
          (select coalesce(json_agg(json_build_object('url', coalesce(s.thumb_url, s.image_url),
              'alt', coalesce(s.alt_text, s.title, '')) order by x.ord), '[]'::json)
            from unnest(f.screen_ids) with ordinality x(id, ord)
            join screens s on s.id = x.id
            where x.ord <= 3) as thumbs
        from flows f
        left join taxonomy t on t.kind = 'flow_type' and t.slug = f.flow_type
        where f.app_id = ${app.id}
        order by f.name`,
      sql`
        select p.slug, p.title, p.summary, p.featured_at, coalesce(s.thumb_url, s.image_url) as thumb,
          coalesce(s.alt_text, p.title) as alt
        from patterns p join screens s on s.id = p.screen_id
        where s.app_id = ${app.id}
        order by p.featured_at desc nulls last, p.rubric_avg desc nulls last, p.title`,
      sql`
        select captured_at, design_system from app_versions
        where app_id = ${app.id} order by captured_at desc`,
      sql`
        select slug from systems
        where app_id = ${app.id} and status = 'published' and visibility = 'public'
        order by created_at limit 1`,
    ]);

    let system: SystemSummary | null = null;
    const latest = versions.find((v) => hasSystem(summarizeSystem(v.design_system)));
    if (latest) {
      system = {
        ...summarizeSystem(latest.design_system),
        capturedAt: latest.captured_at as Date,
        systemSlug: systems[0] ? String(systems[0].slug) : null,
      };
    }

    return {
      app,
      screens: screens.map((r) => {
        const full = String(r.thumb_url ?? r.image_url);
        const type = (r.screen_type as string | null) ?? null;
        return {
          id: String(r.id),
          title: String(r.title ?? `${app.name} ${type ?? 'screen'}`),
          appSlug: app.slug,
          appName: app.name,
          screenType: type,
          platform: String(r.platform),
          theme: String(r.theme),
          thumbUrl: viewThumb(full),
          fullUrl: full,
          blur: (r.blur_data_url as string | null) ?? null,
          width: num(r.width),
          height: num(r.height),
          pulls: num(r.pulls),
          altText: String(r.alt_text ?? r.title ?? `${app.name} screen`),
        } satisfies ScreenCard;
      }),
      flows: flows.map((r) => ({
        slug: String(r.slug),
        name: String(r.name),
        flowType: String(r.flow_type),
        flowTypeName: String(r.flow_type_name),
        steps: num(r.steps),
        thumbs: ((r.thumbs as { url: string; alt: string }[] | null) ?? []).map((t) => ({
          url: viewThumb(t.url),
          alt: t.alt,
        })),
      })),
      patterns: patterns.map((r) => ({
        slug: String(r.slug),
        title: String(r.title),
        summary: (r.summary as string | null) ?? null,
        thumbUrl: viewThumb(String(r.thumb)),
        alt: String(r.alt),
        featured: r.featured_at != null,
      })),
      system,
      versionCount: versions.length,
    };
  });
}

export interface AppVersion {
  id: string;
  capturedAt: Date;
  diffSummary: string | null;
  screenCount: number;
  palette: { hex: string; role: string }[];
  fonts: { role: string; family: string }[];
  thumb: { id: string; url: string; alt: string } | null;
}

/** Capture history for /a/[slug]/history, newest first. */
export function getAppHistory(
  slug: string,
): Promise<{ app: AppInfo; versions: AppVersion[] } | null> {
  return asAnon(async (sql) => {
    const app = await appRow(sql, slug);
    if (!app) return null;
    const rows = await sql`
      select v.id, v.captured_at, v.diff_summary, v.design_system,
        (select count(*) from screens s where s.app_version_id = v.id) as screen_count,
        rep.id as thumb_id, coalesce(rep.thumb_url, rep.image_url) as thumb_url,
        coalesce(rep.alt_text, rep.title) as thumb_alt
      from app_versions v
      left join lateral (
        select s.id, s.thumb_url, s.image_url, s.alt_text, s.title from screens s
        where s.app_version_id = v.id
        order by (s.screen_type = 'home') desc nulls last, (s.theme = 'light') desc,
          s.viewport desc nulls last, s.captured_at
        limit 1
      ) rep on true
      where v.app_id = ${app.id}
      order by v.captured_at desc`;
    return {
      app,
      versions: rows.map((r) => {
        const sys = summarizeSystem(r.design_system);
        return {
          id: String(r.id),
          capturedAt: r.captured_at as Date,
          diffSummary: (r.diff_summary as string | null) ?? null,
          screenCount: num(r.screen_count),
          palette: sys.palette.slice(0, 8),
          fonts: sys.fonts,
          thumb: r.thumb_id
            ? {
                id: String(r.thumb_id),
                url: viewThumb(String(r.thumb_url)),
                alt: String(r.thumb_alt ?? `${app.name} home page`),
              }
            : null,
        };
      }),
    };
  });
}

export interface FlowStep {
  index: number;
  screenId: string;
  title: string;
  screenType: string | null;
  theme: string;
  thumbUrl: string;
  alt: string;
  blur: string | null;
  note: string | null;
}

export interface FlowPage {
  slug: string;
  name: string;
  flowType: string;
  flowTypeName: string;
  app: { slug: string; name: string; creditName: string; creditUrl: string };
  autoCaptured: boolean;
  steps: FlowStep[];
  others: { slug: string; name: string }[];
}

/** Everything on /flows/[slug], steps in the order of flows.screen_ids. */
export function getFlowPage(slug: string): Promise<FlowPage | null> {
  return asAnon(async (sql) => {
    const [f] = await sql`
      select f.id, f.slug, f.name, f.flow_type, f.step_notes, f.app_id,
        coalesce(t.name, initcap(replace(f.flow_type, '-', ' '))) as flow_type_name,
        a.slug as app_slug, a.name as app_name, a.credit_name, a.credit_url
      from flows f
      join apps a on a.id = f.app_id
      left join taxonomy t on t.kind = 'flow_type' and t.slug = f.flow_type
      where f.slug = ${slug}`;
    if (!f) return null;
    const [steps, others] = await Promise.all([
      // Screens hidden by RLS drop out; the original position keeps notes aligned.
      sql`
        select x.ord, s.id, s.title, s.screen_type, s.theme, s.thumb_url, s.image_url,
          s.alt_text, s.blur_data_url, s.source
        from flows f, unnest(f.screen_ids) with ordinality x(id, ord)
        join screens s on s.id = x.id
        where f.id = ${f.id}
        order by x.ord`,
      sql`
        select slug, name from flows
        where app_id = ${f.app_id} and id <> ${f.id}
        order by name limit 6`,
    ]);
    const notes = (f.step_notes as string[] | null) ?? [];
    const appName = String(f.app_name);
    return {
      slug: String(f.slug),
      name: String(f.name),
      flowType: String(f.flow_type),
      flowTypeName: String(f.flow_type_name),
      app: {
        slug: String(f.app_slug),
        name: appName,
        creditName: String(f.credit_name),
        creditUrl: String(f.credit_url),
      },
      autoCaptured: steps.length > 0 && steps.every((s) => s.source === 'explorer'),
      steps: steps.map((s, i) => {
        const type = (s.screen_type as string | null) ?? null;
        const note = notes[num(s.ord) - 1];
        return {
          index: i + 1,
          screenId: String(s.id),
          title: String(s.title ?? `${appName} ${type ?? 'screen'}`),
          screenType: type,
          theme: String(s.theme),
          thumbUrl: viewThumb(String(s.thumb_url ?? s.image_url)),
          alt: String(s.alt_text ?? s.title ?? `${appName} screen`),
          blur: (s.blur_data_url as string | null) ?? null,
          note: note?.trim() ? note : null,
        };
      }),
      others: others.map((o) => ({ slug: String(o.slug), name: String(o.name) })),
    };
  });
}
