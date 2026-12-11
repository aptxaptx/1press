import { buildVariants, PROMPT_TOOLS, type PatternTokens, type PromptTool } from '@1press/taste';
import { asAnon, num } from '@/lib/community/db';
import { type ScreenCard, viewThumb } from './queries';

export interface WhyPoint {
  title: string;
  body: string;
  principle: string | null;
}
export interface Callout {
  x: number;
  y: number;
  label: string;
}

export interface AppCredit {
  slug: string;
  name: string;
  url: string;
  creditName: string;
  creditUrl: string;
  category: string | null;
}

export interface PatternDetail {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  screenId: string;
  screenType: string | null;
  imageUrl: string;
  /** Large but not full-size capture for the page (1280px wide when the engine wrote it). */
  displayUrl: string;
  width: number;
  height: number;
  altText: string;
  blur: string | null;
  autoCaptured: boolean;
  tokens: PatternTokens;
  prompt: string;
  variants: Record<PromptTool, string>;
  why: WhyPoint[];
  callouts: Callout[];
  rubric: Record<string, number>;
  rubricAvg: number | null;
  featuredAt: string | null;
  updatedAt: string;
  pulls: number;
  app: AppCredit;
  creator: { handle: string; name: string | null } | null;
}

const asTokens = (t: unknown): PatternTokens => {
  const o = (t ?? {}) as Partial<PatternTokens>;
  return {
    colors: o.colors ?? {},
    fonts: o.fonts ?? { heading: 'system-ui', body: 'system-ui' },
    typeScale: o.typeScale ?? [],
    spacing: o.spacing ?? [],
    radius: o.radius ?? [],
    ...(o.shadow ? { shadow: o.shadow } : {}),
  };
};

/** -full.webp -> -full-1280.webp: the engine's large rendition, smaller than the original. */
export function largeRendition(url: string, width: number): string {
  return width > 1280 ? url.replace(/-full\.webp$/, '-full-1280.webp') : url;
}

function appFrom(r: Record<string, unknown>): AppCredit {
  return {
    slug: String(r.app_slug),
    name: String(r.app_name),
    url: String(r.app_url),
    creditName: String(r.credit_name ?? r.app_name),
    creditUrl: String(r.credit_url ?? r.app_url),
    category: (r.category as string | null) ?? null,
  };
}

export function getPattern(slug: string): Promise<PatternDetail | null> {
  return asAnon(async (sql) => {
    const [r] = await sql`
      select p.*, s.screen_type, s.image_url, s.width, s.height, s.alt_text, s.blur_data_url, s.source,
        a.slug as app_slug, a.name as app_name, a.url as app_url, a.credit_name, a.credit_url, a.category,
        pr.handle, pr.name as creator_name, coalesce(st.pulls, 0) as pulls
      from patterns p
      join screens s on s.id = p.screen_id
      join apps a on a.id = s.app_id
      left join profiles pr on pr.id = p.creator_id
      left join item_stats st on st.item_type = 'pattern' and st.item_id = p.id
      where p.slug = ${slug} and p.status = 'published'`;
    if (!r) return null;
    const tokens = asTokens(r.tokens);
    const stored = (r.prompt_variants ?? {}) as Partial<Record<PromptTool, string>>;
    const why = ((r.why ?? []) as Partial<WhyPoint>[]).map((w) => ({
      title: String(w.title ?? ''),
      body: String(w.body ?? ''),
      principle: w.principle ?? null,
    }));
    const app = appFrom(r);
    const fallback = PROMPT_TOOLS.some((t) => !stored[t])
      ? buildVariants({
          slug,
          title: String(r.title),
          appName: app.name,
          screenType: String(r.screen_type ?? 'screen'),
          tokens,
          why,
          structure: [],
        })
      : null;
    const variants = Object.fromEntries(
      PROMPT_TOOLS.map((t) => [t, stored[t] ?? fallback![t]]),
    ) as Record<PromptTool, string>;
    const width = num(r.width);
    return {
      id: String(r.id),
      slug,
      title: String(r.title),
      summary: (r.summary as string | null) ?? null,
      screenId: String(r.screen_id),
      screenType: (r.screen_type as string | null) ?? null,
      imageUrl: String(r.image_url),
      displayUrl: largeRendition(String(r.image_url), width),
      width,
      height: num(r.height),
      altText: String(r.alt_text ?? r.title),
      blur: (r.blur_data_url as string | null) ?? null,
      autoCaptured: r.source === 'explorer',
      tokens,
      prompt: String(r.prompt),
      variants,
      why,
      callouts: ((r.callouts ?? []) as Callout[]).filter(
        (c) => typeof c.x === 'number' && typeof c.y === 'number' && c.label,
      ),
      rubric: (r.rubric ?? {}) as Record<string, number>,
      rubricAvg: r.rubric_avg == null ? null : Number(r.rubric_avg),
      featuredAt: r.featured_at ? new Date(r.featured_at as string).toISOString() : null,
      updatedAt: new Date(r.updated_at as string).toISOString(),
      pulls: num(r.pulls),
      app,
      creator: r.handle
        ? { handle: String(r.handle), name: (r.creator_name as string | null) ?? null }
        : null,
    };
  });
}

export interface PatternCard {
  slug: string;
  title: string;
  appName: string;
  thumbUrl: string;
  pulls: number;
}

/** Other published patterns: same screen type first, then same app, then the rest. */
export function relatedPatterns(
  p: { id: string; screenType: string | null; appSlug: string },
  limit = 3,
): Promise<PatternCard[]> {
  return asAnon(async (sql) => {
    const rows = await sql`
      select p.slug, p.title, a.name as app_name, coalesce(s.thumb_url, s.image_url) as thumb, coalesce(st.pulls, 0) as pulls
      from patterns p join screens s on s.id = p.screen_id join apps a on a.id = s.app_id
      left join item_stats st on st.item_type = 'pattern' and st.item_id = p.id
      where p.status = 'published' and p.id <> ${p.id}
      order by (s.screen_type is not distinct from ${p.screenType}) desc, (a.slug = ${p.appSlug}) desc,
        p.rubric_avg desc nulls last, p.slug
      limit ${limit}`;
    return rows.map((r) => ({
      slug: String(r.slug),
      title: String(r.title),
      appName: String(r.app_name),
      thumbUrl: viewThumb(String(r.thumb)),
      pulls: num(r.pulls),
    }));
  });
}

export interface ScreenVariant {
  id: string;
  viewport: number | null;
  theme: string;
}

export interface ScreenDetail {
  id: string;
  title: string;
  summary: string | null;
  screenType: string | null;
  platform: string;
  theme: string;
  viewport: number | null;
  pageUrl: string | null;
  imageUrl: string;
  displayUrl: string;
  width: number;
  height: number;
  altText: string;
  blur: string | null;
  ocrText: string;
  uiElements: { slug: string; name: string }[];
  styles: { slug: string; name: string }[];
  colors: string[];
  tasteScore: number | null;
  autoCaptured: boolean;
  capturedAt: string;
  pulls: number;
  app: AppCredit;
  variants: ScreenVariant[];
  pattern: { slug: string; title: string } | null;
  flows: { slug: string; name: string; step: number }[];
}

export function getScreen(id: string): Promise<ScreenDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Promise.resolve(null);
  return asAnon(async (sql) => {
    const [r] = await sql`
      select s.*, a.slug as app_slug, a.name as app_name, a.url as app_url, a.credit_name, a.credit_url, a.category,
        coalesce(st.pulls, 0) as pulls
      from screens s join apps a on a.id = s.app_id
      left join item_stats st on st.item_type = 'screen' and st.item_id = s.id
      where s.id = ${id} and s.status = 'published'`;
    if (!r) return null;
    const pageKey = (r.page_url as string | null) ?? String(r.id);
    const [variants, pattern, flows, names] = await Promise.all([
      sql`select id, viewport, theme from screens
          where app_id = ${r.app_id as string} and coalesce(page_url, id::text) = ${pageKey} and status = 'published'
          order by (theme = 'light') desc, viewport desc nulls last`,
      sql`select p.slug, p.title from patterns p join screens s on s.id = p.screen_id
          where p.status = 'published' and s.app_id = ${r.app_id as string} and coalesce(s.page_url, s.id::text) = ${pageKey}
          order by p.featured_at desc nulls last limit 1`,
      sql`select f.slug, f.name, array_position(f.screen_ids, x.id) as step
          from flows f, (select id from screens where app_id = ${r.app_id as string} and coalesce(page_url, id::text) = ${pageKey}) x
          where f.status = 'published' and x.id = any(f.screen_ids)
          group by f.slug, f.name, step order by f.name`,
      sql`select kind, slug, name from taxonomy where kind in ('ui_element', 'style')
          and slug = any(${[...((r.ui_elements as string[]) ?? []), ...((r.styles as string[]) ?? [])]})`,
    ]);
    const nameOf = (kind: string, slug: string) =>
      String(
        names.find((n) => n.kind === kind && n.slug === slug)?.name ?? slug.replace(/-/g, ' '),
      );
    const width = num(r.width);
    const appName = String(r.app_name);
    const seenFlow = new Set<string>();
    return {
      id: String(r.id),
      title: String(r.title ?? `${appName} ${r.screen_type ?? 'screen'}`),
      summary: (r.summary as string | null) ?? null,
      screenType: (r.screen_type as string | null) ?? null,
      platform: String(r.platform),
      theme: String(r.theme),
      viewport: r.viewport == null ? null : num(r.viewport),
      pageUrl: (r.page_url as string | null) ?? null,
      imageUrl: String(r.image_url),
      displayUrl: largeRendition(String(r.image_url), width),
      width,
      height: num(r.height),
      altText: String(r.alt_text ?? r.title ?? `${appName} screen`),
      blur: (r.blur_data_url as string | null) ?? null,
      ocrText: String(r.ocr_text ?? ''),
      uiElements: ((r.ui_elements as string[]) ?? []).map((slug) => ({
        slug,
        name: nameOf('ui_element', slug),
      })),
      styles: ((r.styles as string[]) ?? []).map((slug) => ({ slug, name: nameOf('style', slug) })),
      colors: (r.colors as string[]) ?? [],
      tasteScore: r.taste_score == null ? null : num(r.taste_score),
      autoCaptured: r.source === 'explorer',
      capturedAt: new Date(r.captured_at as string).toISOString(),
      pulls: num(r.pulls),
      app: appFrom(r),
      variants: variants.map((v) => ({
        id: String(v.id),
        viewport: v.viewport == null ? null : num(v.viewport),
        theme: String(v.theme),
      })),
      pattern: pattern[0]
        ? { slug: String(pattern[0].slug), title: String(pattern[0].title) }
        : null,
      flows: flows
        .filter((f) => !seenFlow.has(String(f.slug)) && seenFlow.add(String(f.slug)))
        .map((f) => ({ slug: String(f.slug), name: String(f.name), step: num(f.step) })),
    };
  });
}

/** Screens like this one: same type from other apps first, then same app. */
export function relatedScreens(
  s: { id: string; screenType: string | null; appSlug: string; theme: string },
  limit = 6,
): Promise<ScreenCard[]> {
  return asAnon(async (sql) => {
    const rows = await sql`
      select l.id, l.title, l.screen_type, l.platform, l.theme, l.thumb_url, l.image_url, l.blur_data_url,
        l.width, l.height, l.alt_text, a.slug as app_slug, a.name as app_name, coalesce(st.pulls, 0) as pulls
      from library_pages l join apps a on a.id = l.app_id
      left join item_stats st on st.item_type = 'screen' and st.item_id = l.id
      where l.theme = ${s.theme} and l.id <> ${s.id}
        and (l.screen_type is not distinct from ${s.screenType} or a.slug = ${s.appSlug})
      order by (l.screen_type is not distinct from ${s.screenType}) desc, (a.slug <> ${s.appSlug}) desc,
        l.taste_score desc nulls last, l.id
      limit ${limit}`;
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title ?? `${r.app_name} screen`),
      appSlug: String(r.app_slug),
      appName: String(r.app_name),
      screenType: (r.screen_type as string | null) ?? null,
      platform: String(r.platform),
      theme: String(r.theme),
      thumbUrl: viewThumb(String(r.thumb_url ?? r.image_url)),
      fullUrl: String(r.thumb_url ?? r.image_url),
      blur: (r.blur_data_url as string | null) ?? null,
      width: num(r.width),
      height: num(r.height),
      pulls: num(r.pulls),
      altText: String(r.alt_text ?? r.title ?? 'Screen'),
    }));
  });
}
