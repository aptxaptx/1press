import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClaims, as, userClaims, type Claims, type Sql } from '../src/index';
import { seedTaxonomy } from '../src/taxonomy';
import { freshDb } from './helpers';

describe('submissions and the curator queue (P1-31)', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  const ids: Record<string, string> = {};
  const u = (who: string) => userClaims(ids[who]!);
  const asT = <T>(c: Claims, fn: (tx: Sql) => Promise<T>) => as(c, fn, sql);

  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
    await seedTaxonomy(sql);
    for (const who of ['member', 'curator']) {
      const [row] = await sql<
        { id: string }[]
      >`insert into auth.users (email) values (${who + '@test.dev'}) returning id`;
      ids[who] = row!.id;
    }
    await sql`update profiles set role = 'curator' where id = ${ids.curator!}`;
  });
  afterAll(async () => ctx.drop());

  async function submit(url: string, shots = 1): Promise<string> {
    const meta = Array.from({ length: shots }, (_, i) => ({
      i,
      url: `/media/submissions/x${i}.png`,
      width: 1440,
      height: 900,
    }));
    const [row] = await asT(
      u('member'),
      (tx) => tx<
        { id: string }[]
      >`insert into submissions (user_id, url, note, screenshots, screenshot_meta)
        values (${ids.member!}, ${url}, 'Clean pricing', ${meta.map((m) => m.url)}, ${tx.json(meta)})
        returning id`,
    );
    return row!.id;
  }

  it('members submit; anon cannot; a member sees only their own', async () => {
    const id = await submit('https://www.acme-pricing.dev/pricing');
    await expect(
      asT(
        anonClaims,
        (tx) => tx`insert into submissions (user_id, url) values (${ids.member!}, 'https://x.dev')`,
      ),
    ).rejects.toThrow();
    const mine = await asT(u('member'), (tx) => tx`select id from submissions`);
    expect(mine.map((r) => r.id)).toContain(id);
    const anon = await asT(anonClaims, (tx) => tx`select id from submissions`);
    expect(anon).toHaveLength(0);
  });

  it('a member cannot approve, by function or by direct update', async () => {
    const id = await submit('https://member-tries.dev');
    await expect(
      asT(u('member'), (tx) => tx`select review_submission(${id}, 'approve')`),
    ).rejects.toThrow(/only curators/);
    await asT(u('member'), (tx) => tx`update submissions set status = 'approved' where id = ${id}`);
    const [row] = await sql<{ status: string }[]>`select status from submissions where id = ${id}`;
    expect(row!.status).toBe('pending');
  });

  it('approval publishes the screenshots in the library and queues the site for the Explorer', async () => {
    const id = await submit('https://www.acme-pricing.dev/pricing', 2);
    const [r] = await asT(
      u('curator'),
      (tx) =>
        tx<
          { app: string }[]
        >`select review_submission(${id}, 'approve', null, 'pricing', 'fintech') as app`,
    );
    const visible = await asT(
      anonClaims,
      (tx) => tx<{ screen_type: string; source: string; app_id: string }[]>`
        select s.screen_type, s.source, s.app_id from library_pages s join apps a on a.id = s.app_id
        where a.slug = 'acme-pricing'`,
    );
    expect(visible).toHaveLength(2);
    expect(visible.every((s) => s.screen_type === 'pricing' && s.source === 'submission')).toBe(
      true,
    );
    expect(visible[0]!.app_id).toBe(r!.app);
    const [cand] = await sql<{ priority: number; app_id: string }[]>`
      select priority, app_id from explorer_candidates where url = 'https://acme-pricing.dev'`;
    expect(cand!.priority).toBe(100);
    expect(cand!.app_id).toBe(r!.app);
    const [sub] = await sql<{ status: string; reviewer_id: string }[]>`
      select status, reviewer_id from submissions where id = ${id}`;
    expect(sub).toMatchObject({ status: 'approved', reviewer_id: ids.curator });
    const notes = await sql`select kind from notifications where user_id = ${ids.member!}`;
    expect(notes.map((n) => n.kind)).toContain('submission_reviewed');
    // A second submission for the same host reuses the app.
    const again = await submit('https://acme-pricing.dev/');
    const [r2] = await asT(
      u('curator'),
      (tx) => tx<{ app: string }[]>`select review_submission(${again}, 'approve') as app`,
    );
    expect(r2!.app).toBe(r!.app);
  });

  it('reject and request changes need a reason and never create screens', async () => {
    const id = await submit('https://nope.dev');
    await expect(
      asT(u('curator'), (tx) => tx`select review_submission(${id}, 'reject')`),
    ).rejects.toThrow(/reason/);
    await asT(
      u('curator'),
      (tx) => tx`select review_submission(${id}, 'changes', 'Add a screenshot')`,
    );
    await asT(u('curator'), (tx) => tx`select review_submission(${id}, 'reject', 'Off topic')`);
    const [row] = await sql<{ status: string; reason: string }[]>`
      select status, reason from submissions where id = ${id}`;
    expect(row).toEqual({ status: 'rejected', reason: 'Off topic' });
    await expect(
      asT(u('curator'), (tx) => tx`select review_submission(${id}, 'approve')`),
    ).rejects.toThrow(/already reviewed/);
    const apps = await sql`select 1 from apps where slug = 'nope'`;
    expect(apps).toHaveLength(0);
  });

  it('curators fix tags, publish drafts and feature only qualifying patterns', async () => {
    const [app] = await sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url) values ('t', 'T', 'https://t.dev', 'T', 'https://t.dev') returning id`;
    const [low] = await sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height, tag_confidence, ui_elements)
      values (${app!.id}, '/l.png', 10, 10, 0.4, '{}') returning id`;
    const [draft] = await sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height, status) values (${app!.id}, '/d.png', 10, 10, 'draft') returning id`;

    await expect(
      asT(u('member'), (tx) => tx`select curate_screen_tags(${low!.id}, 'pricing', ${['toggle']})`),
    ).rejects.toThrow(/only curators/);
    await expect(
      asT(u('curator'), (tx) => tx`select curate_screen_tags(${low!.id}, 'not-a-type', ${[]})`),
    ).rejects.toThrow(/unknown screen type/);
    const [el] = await sql<
      { slug: string }[]
    >`select slug from taxonomy where kind = 'ui_element' and parent_id is not null limit 1`;
    await asT(
      u('curator'),
      (tx) => tx`select curate_screen_tags(${low!.id}, 'pricing', ${[el!.slug, 'bogus']})`,
    );
    const [fixed] = await sql<
      { screen_type: string; ui_elements: string[]; tag_confidence: number }[]
    >`
      select screen_type, ui_elements, tag_confidence from screens where id = ${low!.id}`;
    expect(fixed).toEqual({ screen_type: 'pricing', ui_elements: [el!.slug], tag_confidence: 1 });

    await asT(u('curator'), (tx) => tx`select review_screen(${draft!.id}, 'publish')`);
    const pub = await asT(anonClaims, (tx) => tx`select id from screens where id = ${draft!.id}`);
    expect(pub).toHaveLength(1);

    const [weak] = await sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, title, prompt, status, rubric_avg)
      values ('weak', ${low!.id}, 'Weak', 'p', 'published', 3.2) returning id`;
    const [strong] = await sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, title, prompt, status, rubric_avg, callouts)
      values ('strong', ${low!.id}, 'Strong', 'p', 'published', 4.4, '[{},{},{}]') returning id`;
    await expect(
      asT(u('curator'), (tx) => tx`select feature_pattern(${weak!.id}, true)`),
    ).rejects.toThrow(/rubric average/);
    await asT(u('curator'), (tx) => tx`select feature_pattern(${strong!.id}, true)`);
    const log = await sql`select action from featuring_log where item_id = ${strong!.id}`;
    expect(log.map((l) => l.action)).toEqual(['featured']);
  });
  it('curators turn a featured candidate into a pattern in review; members cannot', async () => {
    const [app] = await sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('cand', 'Cand', 'https://cand.dev', 'Cand', 'https://cand.dev') returning id`;
    const [screen] = await sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height, score_route, rubric, rubric_avg)
      values (${app!.id}, '/c.png', 10, 10, 'candidate', ${sql.json({ hierarchy: 5 })}, 4.4)
      returning id`;
    const pattern = (tx: Sql, slug: string) => tx`
      insert into patterns (slug, screen_id, title, prompt, why, rubric, rubric_avg, status)
      values (${slug}, ${screen!.id}, 'Cand pricing', 'Build it', ${tx.json([{ title: 'a', body: 'b' }])},
        ${tx.json({ hierarchy: 5 })}, 4.4, 'review')`;
    await expect(asT(u('member'), (tx) => pattern(tx, 'cand-member'))).rejects.toThrow();
    await asT(u('curator'), (tx) => pattern(tx, 'cand-pricing'));
    const queue = await asT(
      u('curator'),
      (tx) => tx<{ slug: string }[]>`select slug from patterns where status = 'review'`,
    );
    expect(queue.map((r) => r.slug)).toContain('cand-pricing');
    // The candidate leaves the /curate list once it has a pattern.
    const [left] = await sql<{ n: number }[]>`
      select count(*)::int as n from screens s where s.score_route = 'candidate'
        and not exists (select 1 from patterns p where p.screen_id = s.id)`;
    expect(left!.n).toBe(0);
  });
});
