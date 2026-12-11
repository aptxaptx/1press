import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifyUnsubscribe } from '../src/notifications';
import { queueEmails, sendQueued, unsubscribe } from '../src/outbox';
import { freshDb, type TestDb } from './db';

const SECRET = 'test-secret';
const opts = { origin: 'https://1press.com', secret: SECRET };

interface Outbox {
  user_id: string;
  kind: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  unsubscribe_token: string;
  notification_id: string | null;
  status: string;
}

describe('email outbox', () => {
  let t: TestDb;
  let maker = '';
  let fan = '';
  let quiet = '';
  let pattern = '';
  const outbox = (user: string) =>
    t.sql<Outbox[]>`select * from email_outbox where user_id = ${user} order by created_at, kind`;

  beforeAll(async () => {
    t = await freshDb();
    maker = await t.user('maker', 'creator');
    fan = await t.user('fan');
    quiet = await t.user('quiet');
    const [app] = await t.sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('a', 'A', 'https://a.dev', 'A', 'https://a.dev') returning id`;
    const [s] = await t.sql<{ id: string }[]>`
      insert into screens (app_id, image_url, width, height) values (${app!.id}, '/x.webp', 1, 1) returning id`;
    const [p] = await t.sql<{ id: string }[]>`
      insert into patterns (slug, screen_id, creator_id, title, prompt, status)
      values ('calm', ${s!.id}, ${maker}, 'Calm settings', 'x', 'published') returning id`;
    pattern = p!.id;
  });
  afterAll(async () => t.drop());

  it('queues notification emails with one link and a one-click unsubscribe header', async () => {
    await t.asUser(
      fan,
      (tx) => tx`insert into follows (user_id, creator_id) values (${fan}, ${maker})`,
    );
    await t.asUser(
      fan,
      (tx) =>
        tx`insert into comments (user_id, item_type, item_id, body) values (${fan}, 'pattern', ${pattern}, 'Lovely')`,
    );
    const report = await queueEmails(t.sql, { ...opts, lifecycle: [] });
    expect(report.notifications).toEqual({ queued: 1, skipped: 1 });
    const rows = (await outbox(maker)).filter((r) => r.notification_id);
    expect(rows.map((r) => r.kind)).toEqual(['comment']);
    const email = rows[0]!;
    const hrefs = [...email.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs).toHaveLength(2);
    expect(hrefs[0]).toBe('https://1press.com/p/calm');
    expect(hrefs[1]).toMatch(/^https:\/\/1press\.com\/unsubscribe\?token=/);
    expect(email.headers['List-Unsubscribe']).toMatch(
      /^<https:\/\/1press\.com\/unsubscribe\/one-click\?token=/,
    );
    expect(email.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(verifyUnsubscribe(email.unsubscribe_token, SECRET)).toEqual({
      userId: maker,
      kind: 'comment',
    });
    const pending = await t.sql`select 1 from notifications where emailed_at is null`;
    expect(pending).toHaveLength(0);
    // A second run does nothing new.
    expect((await queueEmails(t.sql, { ...opts, lifecycle: [] })).notifications).toEqual({
      queued: 0,
      skipped: 0,
    });
  });

  it('honors per-kind, group and all unsubscribes', async () => {
    await unsubscribe(t.sql, maker, 'comment');
    await t.asUser(
      fan,
      (tx) =>
        tx`insert into comments (user_id, item_type, item_id, body) values (${fan}, 'pattern', ${pattern}, 'Again')`,
    );
    await t.sql`update patterns set featured_at = now() where id = ${pattern}`;
    const report = await queueEmails(t.sql, { ...opts, lifecycle: [] });
    expect(report.notifications).toEqual({ queued: 1, skipped: 1 });
    expect((await outbox(maker)).map((r) => r.kind).sort()).toEqual(['comment', 'featured']);
    await unsubscribe(t.sql, maker, 'all');
    const [p] = await t.sql<
      { email_unsubscribed: string[] }[]
    >`select email_unsubscribed from profiles where id = ${maker}`;
    expect(p!.email_unsubscribed).toEqual(['all']);
  });

  it('emails review decisions under the pattern_review switch', async () => {
    const curator = await t.user('cura', 'curator');
    const writer = await t.user('writer', 'creator');
    const app = await t.asUser(
      writer,
      async (tx) => (await tx<{ id: string }[]>`select studio_app() as id`)[0]!.id,
    );
    const id = await t.asUser(writer, async (tx) => {
      const [s] = await tx<
        { id: string }[]
      >`insert into screens (app_id, image_url, width, height, source, status, created_by)
        values (${app}, '/media/studio/x.png', 10, 10, 'creator', 'draft', ${writer}) returning id`;
      const [p] = await tx<
        { id: string }[]
      >`insert into patterns (slug, screen_id, creator_id, title, prompt, status)
        values ('w-1', ${s!.id}, ${writer}, 'Quiet table', 'x', 'review') returning id`;
      return p!.id;
    });
    await t.asUser(
      curator,
      (tx) => tx`select review_pattern(${id}, 'changes', 'Crop the sidebar')`,
    );
    await queueEmails(t.sql, { ...opts, lifecycle: [] });
    const [mail] = await outbox(writer);
    expect(mail!.kind).toBe('pattern_changes');
    expect(mail!.html).toContain(`https://1press.com/studio/${id}`);
    expect(mail!.text).toContain('Crop the sidebar');
    expect(verifyUnsubscribe(mail!.unsubscribe_token, SECRET)?.kind).toBe('pattern_review');
  });

  it('sends welcome and first pull once each, and skips the unsubscribed', async () => {
    await unsubscribe(t.sql, quiet, 'all');
    const first = await queueEmails(t.sql, { ...opts, lifecycle: ['welcome'] });
    // maker unsubscribed from all, quiet too; fan, cura and writer get it.
    expect(first.welcome).toEqual({ queued: 3, skipped: 2 });
    expect((await queueEmails(t.sql, { ...opts, lifecycle: ['welcome'] })).welcome).toEqual({
      queued: 0,
      skipped: 0,
    });
    const [welcome] = (await outbox(fan)).filter((r) => r.kind === 'welcome');
    expect(welcome!.html).toContain('https://1press.com/docs/mcp');

    await t.sql`insert into pulls (item_type, item_id, user_id, source) values ('pattern', ${pattern}, ${fan}, 'copy')`;
    await t.sql`insert into pulls (item_type, item_id, user_id, source) values ('pattern', ${pattern}, ${fan}, 'mcp')`;
    const fp = await queueEmails(t.sql, { ...opts, lifecycle: ['first_pull'] });
    expect(fp.first_pull).toEqual({ queued: 1, skipped: 0 });
    expect(
      (await queueEmails(t.sql, { ...opts, lifecycle: ['first_pull'] })).first_pull.queued,
    ).toBe(0);
    const [mail] = (await outbox(fan)).filter((r) => r.kind === 'first_pull');
    expect(mail!.text).toContain('You pulled Calm settings.');
    const life =
      await t.sql`select kind, outcome, outbox_id is not null as linked from lifecycle_emails where user_id = ${fan} order by kind`;
    expect(life).toEqual([
      { kind: 'first_pull', outcome: 'queued', linked: true },
      { kind: 'welcome', outcome: 'queued', linked: true },
    ]);
  });

  it('sends the monthly benchmark once per month when votes exist', async () => {
    const now = new Date('2027-01-05T12:00:00Z');
    expect(
      (await queueEmails(t.sql, { ...opts, now, lifecycle: ['benchmark'] })).benchmark.month,
    ).toBeNull();
    const [a] = await t.sql<
      { id: string }[]
    >`insert into benchmark_runs (month, model, brief_slug, with_1press, image_url)
      values ('2026-12', 'claude', 'pricing', true, '/a.png') returning id`;
    const [b] = await t.sql<
      { id: string }[]
    >`insert into benchmark_runs (month, model, brief_slug, with_1press, image_url)
      values ('2026-12', 'claude', 'pricing', false, '/b.png') returning id`;
    // One vote per visitor (press lane: benchmark_votes_voter and one vote per pair per voter).
    for (const [i, choice] of [a!.id, a!.id, a!.id, b!.id].entries())
      await t.sql`insert into benchmark_votes (run_a, run_b, choice, visitor_hash)
        values (${a!.id}, ${b!.id}, ${choice}, ${`visitor-${i}`})`;
    const r = await queueEmails(t.sql, { ...opts, now, lifecycle: ['benchmark'] });
    expect(r.benchmark).toEqual({ queued: 3, skipped: 2, month: '2026-12' });
    const [mail] = (await outbox(fan)).filter((x) => x.kind === 'benchmark');
    expect(mail!.subject).toBe('1press benchmark, December 2026: 75% win rate');
    expect(
      (await queueEmails(t.sql, { ...opts, now, lifecycle: ['benchmark'] })).benchmark.queued,
    ).toBe(0);
  });

  it('delivers queued rows through the sender and retries failures', async () => {
    const queued = await t.sql`select id from email_outbox where status = 'queued'`;
    let n = 0;
    const result = await sendQueued(t.sql, async () => {
      n += 1;
      if (n === 1) throw new Error('rate limited');
      return { id: `re_${n}` };
    });
    expect(result).toEqual({ sent: queued.length - 1, failed: 1 });
    const [failed] = await t.sql<{ status: string; attempts: number; error: string }[]>`
      select status, attempts, error from email_outbox where error is not null`;
    expect(failed).toEqual({ status: 'queued', attempts: 1, error: 'rate limited' });
  });
});
