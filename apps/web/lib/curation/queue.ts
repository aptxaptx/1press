import type { Sql } from '@1press/db';

export interface SubmissionRow {
  id: string;
  url: string;
  note: string | null;
  screenshots: string[];
  status: string;
  reason: string | null;
  created_at: Date;
  handle: string | null;
  name: string | null;
}

export interface ScreenRow {
  id: string;
  title: string | null;
  screen_type: string | null;
  ui_elements: string[];
  image_url: string;
  thumb_url: string | null;
  tag_confidence: number;
  app_name: string;
  app_slug: string;
}

export interface PatternRow {
  id: string;
  slug: string;
  title: string;
  rubric_avg: number | null;
  callouts: number;
  featured: boolean;
}

export interface Term {
  slug: string;
  name: string;
}

/** Everything /curate shows, read with the curator's own rights. */
export async function curateQueue(sql: Sql) {
  const [submissions, drafts, lowConfidence, patterns, screenTypes, categories, counts] =
    await Promise.all([
      sql<SubmissionRow[]>`
        select s.id, s.url, s.note, s.screenshots, s.status, s.reason, s.created_at, p.handle, p.name
        from submissions s left join profiles p on p.id = s.user_id
        where s.status = 'pending' order by s.created_at limit 50`,
      sql<ScreenRow[]>`
        select s.id, s.title, s.screen_type, s.ui_elements, s.image_url, s.thumb_url, s.tag_confidence,
          a.name as app_name, a.slug as app_slug
        from screens s join apps a on a.id = s.app_id
        where s.status = 'draft' order by s.captured_at desc limit 24`,
      sql<ScreenRow[]>`
        select s.id, s.title, s.screen_type, s.ui_elements, s.image_url, s.thumb_url, s.tag_confidence,
          a.name as app_name, a.slug as app_slug
        from screens s join apps a on a.id = s.app_id
        where s.status = 'published' and s.tag_confidence < 0.6
        order by s.tag_confidence, s.captured_at desc limit 24`,
      sql<PatternRow[]>`
        select id, slug, title, rubric_avg, jsonb_array_length(callouts)::int as callouts,
          featured_at is not null as featured
        from patterns where status = 'published'
        order by (featured_at is not null) desc, rubric_avg desc nulls last limit 60`,
      sql<
        Term[]
      >`select slug, name from taxonomy where kind = 'screen_type' and slug not like 'group-%' order by name`,
      sql<Term[]>`select slug, name from taxonomy where kind = 'category' order by name`,
      sql<{ submissions: number; drafts: number; low: number }[]>`
        select
          (select count(*)::int from submissions where status = 'pending') as submissions,
          (select count(*)::int from screens where status = 'draft') as drafts,
          (select count(*)::int from screens where status = 'published' and tag_confidence < 0.6) as low`,
    ]);
  return {
    submissions,
    drafts,
    lowConfidence,
    patterns,
    screenTypes,
    categories,
    counts: counts[0] ?? { submissions: 0, drafts: 0, low: 0 },
  };
}

/** A member's own submissions, newest first. */
export async function mySubmissions(sql: Sql, userId: string) {
  return sql<SubmissionRow[]>`
    select s.id, s.url, s.note, s.screenshots, s.status, s.reason, s.created_at, null as handle, null as name
    from submissions s where s.user_id = ${userId} order by s.created_at desc limit 20`;
}
