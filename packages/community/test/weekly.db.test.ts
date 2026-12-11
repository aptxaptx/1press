import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendWeekly } from '../src/weekly';
import { freshDb, type TestDb } from './db';

const OPTS = { origin: 'https://1press.com', secret: 'test-secret' };

describe('sendWeekly and account deletion', () => {
  let t: TestDb;
  let curator = '';
  let creator = '';
  let issueId = '';
  beforeAll(async () => {
    t = await freshDb();
    curator = await t.user('cur', 'curator');
    creator = await t.user('cre', 'creator');
    await t.user('reader');
    const off = await t.user('quiet');
    const unsub = await t.user('unsub');
    await t.sql`update profiles set email_opt_in = false where id = ${off}`;
    await t.sql`update profiles set email_unsubscribed = '{weekly}' where id = ${unsub}`;
    const [w] = await t.sql<{ id: string }[]>`
      insert into weekly_issues (number, slug, title, body, author_id)
      values (1, '1-quiet', 'Quiet', 'A paragraph about a quiet page.', ${curator}) returning id`;
    issueId = w!.id;
  });
  afterAll(async () => t.drop());

  it('refuses drafts', async () => {
    expect(await sendWeekly(t.sql, issueId, OPTS)).toEqual({
      ok: false,
      error: 'Publish the issue before sending it.',
    });
  });

  it('queues one email per subscribed member, once', async () => {
    await t.sql`update weekly_issues set published_at = now() where id = ${issueId}`;
    const res = await sendWeekly(t.sql, issueId, OPTS);
    expect(res).toEqual({ ok: true, recipients: 3, skipped: 2 });
    const rows = await t.sql<{ to_email: string; kind: string; subject: string }[]>`
      select to_email, kind, subject from email_outbox order by to_email`;
    expect(rows.map((r) => r.to_email)).toEqual([
      'cre@test.dev',
      'cur@test.dev',
      'reader@test.dev',
    ]);
    expect(rows.every((r) => r.kind === 'weekly' && r.subject === '1press weekly #1: Quiet')).toBe(
      true,
    );
    const [w] = await t.sql<{ recipients: number; sent_at: Date | null }[]>`
      select recipients, sent_at from weekly_issues where id = ${issueId}`;
    expect(w!.recipients).toBe(3);
    expect(w!.sent_at).not.toBeNull();
    expect(await sendWeekly(t.sql, issueId, OPTS)).toEqual({
      ok: false,
      error: 'This issue was already sent.',
    });
    const [{ c }] = (await t.sql<{ c: string }[]>`select count(*) as c from email_outbox`) as [
      { c: string },
    ];
    expect(Number(c)).toBe(3);
  });

  it('lets creators and authors delete their account; their work stays uncredited', async () => {
    const [app] = await t.sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url, claimed_by)
      values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev', ${creator}) returning id`;
    const [s] = await t.sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height) values (${app!.id}, '/x.webp', 1, 1) returning id`;
    const [p] = await t.sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, creator_id, title, prompt, status)
      values ('p', ${s!.id}, ${creator}, 'P', 'x', 'published') returning id`;
    await t.asUser(creator, (tx) => tx`select delete_my_account('cre')`);
    const [row] = await t.sql<
      { creator_id: string | null }[]
    >`select creator_id from patterns where id = ${p!.id}`;
    expect(row!.creator_id).toBeNull();
    const [a] = await t.sql<
      { claimed_by: string | null }[]
    >`select claimed_by from apps where id = ${app!.id}`;
    expect(a!.claimed_by).toBeNull();
    await t.asUser(curator, (tx) => tx`select delete_my_account('cur')`);
    const [w] = await t.sql<
      { author_id: string | null }[]
    >`select author_id from weekly_issues where id = ${issueId}`;
    expect(w!.author_id).toBeNull();
  });
});
