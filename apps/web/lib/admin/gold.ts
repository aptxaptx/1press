import type { Sql } from '@1press/db';
import { SCREEN_TYPES, UI_ELEMENTS, type VocabTerm } from './vocab';

/** Gold set target from CLAUDE.md section 19: 1,000 human-labeled screens. */
export const GOLD_TARGET = 1000;

export interface LabelVocab {
  screenTypes: readonly VocabTerm[];
  uiElements: readonly VocabTerm[];
  source: 'taxonomy' | 'fallback';
}

/** The vocabulary curators label with: public.taxonomy when seeded, else the worker vocab copy. */
export async function labelVocab(sql: Sql): Promise<LabelVocab> {
  const rows = await sql<{ kind: string; slug: string; name: string }[]>`
    select kind, slug, name from taxonomy where kind in ('screen_type', 'ui_element') order by name`;
  const screenTypes = rows.filter((r) => r.kind === 'screen_type');
  const uiElements = rows.filter((r) => r.kind === 'ui_element');
  if (screenTypes.length && uiElements.length) {
    const pick = (r: { slug: string; name: string }) => ({ slug: r.slug, name: r.name });
    return {
      screenTypes: screenTypes.map(pick),
      uiElements: uiElements.map(pick),
      source: 'taxonomy',
    };
  }
  return { screenTypes: SCREEN_TYPES, uiElements: UI_ELEMENTS, source: 'fallback' };
}

export interface GoldScreen {
  id: string;
  app: string;
  app_slug: string;
  page_url: string | null;
  title: string | null;
  image_url: string;
  width: number;
  height: number;
  screen_type: string | null;
  ui_elements: string[];
  tag_confidence: number;
}

/**
 * Next screen to label: an unlabeled current desktop screen. To spread the gold set across screen
 * types, take the (machine-tagged) screen type with the fewest gold labels so far, then a random
 * unlabeled screen of that type. `skip` holds screens the curator passed on this session.
 */
export async function nextGoldScreen(sql: Sql, skip: string[] = []): Promise<GoldScreen | null> {
  const rows = await sql<GoldScreen[]>`
    with cand as (
      select s.id, s.screen_type from screens s
      where s.viewport = 1440 and s.superseded_at is null and s.status = 'published'
        and not exists (select 1 from gold_labels g where g.screen_id = s.id)
        and not (s.id = any(${skip}::uuid[]))
    ),
    labeled as (
      select s.screen_type, count(*) as n from gold_labels g join screens s on s.id = g.screen_id
      group by s.screen_type
    ),
    pick as (
      select c.screen_type from cand c
      left join labeled l on l.screen_type is not distinct from c.screen_type
      group by c.screen_type, l.n order by coalesce(l.n, 0), random() limit 1
    )
    select s.id, a.name as app, a.slug as app_slug, s.page_url, s.title, s.image_url, s.width,
           s.height, s.screen_type, s.ui_elements, s.tag_confidence
    from cand c
    join pick p on p.screen_type is not distinct from c.screen_type
    join screens s on s.id = c.id
    join apps a on a.id = s.app_id
    order by random() limit 1`;
  return rows[0] ?? null;
}

export interface GoldProgress {
  labeled: number;
  mine: number;
  types: number;
}

export async function goldProgress(sql: Sql, userId: string): Promise<GoldProgress> {
  const [r] = await sql<GoldProgress[]>`
    select count(*)::int as labeled,
           count(*) filter (where labeled_by = ${userId})::int as mine,
           count(distinct screen_type)::int as types
    from gold_labels`;
  return r ?? { labeled: 0, mine: 0, types: 0 };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: string): boolean {
  return UUID.test(v);
}

/** Parse the `skip` query value: comma-separated screen ids, newest last, at most 30 kept. */
export function parseSkip(raw: string | string[] | undefined): string[] {
  const v = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
  return v
    .split(',')
    .map((x) => x.trim())
    .filter(isUuid)
    .slice(-30);
}
