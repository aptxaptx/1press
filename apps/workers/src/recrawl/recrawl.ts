import type { Sql } from '@1press/db';
import {
  exploreApp,
  type ExploreApp,
  type ExploreOptions,
  type ExploreReport,
} from '../pipeline/explore';
import { latestVersion } from '../pipeline/publish';
import { storage as defaultStorage, type Storage } from '../storage';
import type { DesignSystem } from '../types';
import { diffSystems, judgeRedesign, recrawlDue, visualDiff, type RedesignVerdict } from './diff';

/**
 * Recrawl and Redesign watch (section 21 step 7, P4-07). Top apps weekly, the rest monthly.
 * A recrawl updates the app's current screens in place under a new app version. When the home
 * page changed enough to count as a redesign, the screens as they were before are kept as
 * history rows (superseded, tied to the old version), patterns curated on the old design follow
 * them, and a Redesign watch draft is queued for curators (D-engine-18).
 */

/** Apps ranked in the top this many by pulls over 30 days recrawl weekly. */
export const TOP_APPS = 25;

export interface DueApp {
  id: string;
  slug: string;
  isTop: boolean;
  lastCaptured: Date;
}

/** Published apps whose latest capture is older than their cadence allows. */
export async function dueApps(
  sql: Sql,
  now = new Date(),
  fallbackTop: string[] = [],
): Promise<DueApp[]> {
  const rows = await sql<{ id: string; slug: string; last: Date | null; pulls: number }[]>`
    select a.id, a.slug, max(v.captured_at) as last,
      (select count(*)::int from public.pulls p join public.screens s on p.item_type = 'screen' and p.item_id = s.id
        where s.app_id = a.id and p.created_at > ${now}::timestamptz - interval '30 days') as pulls
    from public.apps a join public.app_versions v on v.app_id = a.id
    where a.status = 'published'
    group by a.id, a.slug`;
  const anyPulls = rows.some((r) => r.pulls > 0);
  const top = new Set(
    anyPulls
      ? [...rows]
          .sort((a, b) => b.pulls - a.pulls)
          .slice(0, TOP_APPS)
          .map((r) => r.id)
      : rows.filter((r) => fallbackTop.includes(r.slug)).map((r) => r.id),
  );
  return rows
    .filter((r) => r.last)
    .map((r) => ({ id: r.id, slug: r.slug, isTop: top.has(r.id), lastCaptured: new Date(r.last!) }))
    .filter((a) => recrawlDue(a.lastCaptured, a.isTop, now));
}

/** Storage key for a stored image URL, or null when the URL is not from this storage. */
export function keyForUrl(store: Storage, url: string): string | null {
  const base = store.urlFor('x').slice(0, -1);
  return url.startsWith(base) ? url.slice(base.length) : null;
}

type ScreenRow = Record<string, unknown> & {
  id: string;
  page_url: string;
  screen_type: string | null;
  image_url: string;
};

async function currentScreens(sql: Sql, appId: string): Promise<ScreenRow[]> {
  return sql<ScreenRow[]>`
    select * from public.screens where app_id = ${appId} and superseded_at is null and status = 'published'`;
}

/** The home page's desktop light screen among current rows. */
function homeOf(rows: ScreenRow[], appUrl: string): ScreenRow | undefined {
  const wide = rows.filter((r) => r.viewport === 1440);
  const light = wide.filter((r) => r.theme === 'light');
  const desk = light.length ? light : wide;
  const root = new URL(appUrl).origin;
  return (
    desk.find((r) => r.screen_type === 'home') ??
    desk.find((r) => r.page_url.replace(/\/$/, '') === root) ??
    desk[0]
  );
}

export interface RecrawlReport {
  explore: ExploreReport;
  verdict: RedesignVerdict | null;
  postId: string | null;
  historyRows: number;
  movedPatterns: number;
}

export async function recrawlApp(
  sql: Sql,
  app: ExploreApp,
  opts: ExploreOptions = {},
): Promise<RecrawlReport> {
  const store = opts.storage ?? defaultStorage();
  const [appRow] = await sql<
    { id: string; name: string }[]
  >`select id, name from public.apps where slug = ${app.slug}`;
  const prevVersion = appRow ? await latestVersion(sql, appRow.id) : null;
  const before = appRow ? await currentScreens(sql, appRow.id) : [];
  const beforeHome = homeOf(before, app.url);
  // Read the old image now: a same-day recrawl reuses the image keys (D-engine-11).
  const imgBefore = beforeHome ? await loadImage(store, beforeHome.image_url) : null;

  const explore = await exploreApp(sql, app, { ...opts, storage: store });
  const report: RecrawlReport = {
    explore,
    verdict: null,
    postId: null,
    historyRows: 0,
    movedPatterns: 0,
  };
  if (!prevVersion || !explore.versionId || !beforeHome) return report;

  const after = await currentScreens(sql, explore.appId);
  const afterHome = after.find((r) => r.id === beforeHome.id) ?? homeOf(after, app.url);
  const [newVersion] = await sql<{ design_system: DesignSystem }[]>`
    select design_system from public.app_versions where id = ${explore.versionId}`;
  const imgAfter = afterHome && (await loadImage(store, afterHome.image_url));
  if (!imgBefore || !imgAfter || !newVersion) return report;

  // Compare first screens only (the top 900 of 1440 CSS px, at the diff width).
  const visual = await visualDiff(imgBefore, imgAfter, { maxHeight: 450 });
  const verdict = judgeRedesign(
    appRow!.name,
    visual,
    diffSystems(prevVersion.design_system, newVersion.design_system),
  );
  report.verdict = verdict;
  await sql`update public.app_versions set diff_summary = ${verdict.summary}, updated_at = now() where id = ${explore.versionId}`;
  if (!verdict.redesign) return report;

  await sql.begin(async (tx) => {
    // History rows: the screens as they were, tied to the previous version.
    const updatedIds = new Set(after.map((r) => r.id));
    for (const old of before) {
      if (!updatedIds.has(old.id)) continue;
      const { id, search, created_at, updated_at, ...cols } = old;
      void search;
      void created_at;
      void updated_at;
      const [copy] = await tx<{ id: string }[]>`
        insert into public.screens ${tx({ ...cols, app_version_id: prevVersion.id, superseded_at: new Date() } as never)}
        returning id`;
      report.historyRows++;
      // Patterns describe the design they were curated on: they follow the old screen.
      const moved =
        await tx`update public.patterns set screen_id = ${copy!.id}, updated_at = now() where screen_id = ${id}`;
      report.movedPatterns += moved.count;
    }
    const [post] = await tx<{ id: string }[]>`
      insert into public.redesign_posts ${tx({
        app_id: explore.appId,
        from_version_id: prevVersion.id,
        to_version_id: explore.versionId,
        title: `${appRow!.name} has a new design`,
        body: redesignBody(appRow!.name, verdict, report.movedPatterns),
        before_url: beforeHome.image_url,
        after_url: afterHome!.image_url,
        visual_change: Math.round(visual * 1000) / 1000,
        system_diff: tx.json(verdict.system as never),
      } as never)}
      returning id`;
    report.postId = post!.id;
  });
  return report;
}

export function redesignBody(name: string, v: RedesignVerdict, movedPatterns: number): string {
  const lines = [v.summary, '', 'What changed:'];
  const s = v.system;
  if (s.fontsChanged.length) lines.push(`- Typefaces: ${s.fontsChanged.join(', ')}`);
  if (s.accentChanged)
    lines.push(`- Accent: ${s.accentChanged.from ?? 'none'} to ${s.accentChanged.to ?? 'none'}`);
  if (s.backgroundChanged)
    lines.push(
      `- Background: ${s.backgroundChanged.from ?? 'none'} to ${s.backgroundChanged.to ?? 'none'}`,
    );
  if (s.typeScaleChanged) lines.push('- A new type scale');
  if (s.radiusChanged) lines.push('- A new corner radius');
  lines.push(`- ${Math.round(v.visual * 100)}% of the home page's first screen changed`);
  lines.push('', `The previous ${name} screens stay in the app's history.`);
  if (movedPatterns)
    lines.push(`${movedPatterns} curated pattern(s) show the previous design; review them.`);
  lines.push(
    '',
    'Draft for curators: add a sentence on why the change works or does not before publishing.',
  );
  return lines.join('\n');
}

async function loadImage(store: Storage, url: string): Promise<Buffer | null> {
  const key = keyForUrl(store, url);
  return key ? store.get(key) : null;
}
