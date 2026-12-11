import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleSystem } from '../src/systems';
import { freshDb, type TestDb } from './db';

describe('curator review of design systems', () => {
  let t: TestDb;
  let owner = '';
  let curator = '';
  const s = sampleSystem();

  async function systemInReview(slug: string): Promise<string> {
    const [row] = await t.asUser(
      owner,
      (tx) => tx<{ id: string }[]>`
        insert into systems (slug, name, owner_id, creator_id, source, visibility, status)
        values (${slug}, ${slug}, ${owner}, ${owner}, 'creator', 'public', 'draft') returning id`,
    );
    await t.asUser(
      owner,
      (tx) => tx`select publish_system_version(${row!.id}, ${tx.json(s.tokens as never)},
        ${tx.json(s.components as never)}, ${tx.json(s.rules)}, ${s.prompt})`,
    );
    await t.sql`update systems set status = 'review' where id = ${row!.id}`;
    return row!.id;
  }
  const review = (who: string, id: string, decision: string, reason: string | null = null) =>
    t.asUser(
      who,
      (tx) => tx<{ s: string }[]>`select review_system(${id}, ${decision}, ${reason}) as s`,
    );

  beforeAll(async () => {
    t = await freshDb();
    owner = await t.user('sysowner', 'creator');
    curator = await t.user('syscura', 'curator');
  });
  afterAll(async () => t.drop());

  it('only curators review', async () => {
    const id = await systemInReview('only-curators');
    await expect(review(owner, id, 'approve')).rejects.toThrow(/only curators/);
  });

  it('approve publishes, logs, and notifies the owner with a system link', async () => {
    const id = await systemInReview('approve-me');
    const [r] = await review(curator, id, 'approve');
    expect(r!.s).toBe('published');
    const [log] = await t.sql<{ action: string }[]>`
      select action from featuring_log where item_type = 'system' and item_id = ${id}`;
    expect(log!.action).toBe('approved');
    const [n] = await t.sql<{ kind: string; payload: { itemType: string; slug: string } }[]>`
      select kind, payload from notifications where user_id = ${owner} and payload->>'itemId' = ${id}`;
    expect(n!.kind).toBe('pattern_approved');
    expect(n!.payload).toMatchObject({ itemType: 'system', slug: 'approve-me' });
    await expect(review(curator, id, 'approve')).rejects.toThrow(/not in review/);
  });

  it('changes and reject need a reason; changes returns the system to draft', async () => {
    const id = await systemInReview('needs-work');
    await expect(review(curator, id, 'changes')).rejects.toThrow(/reason is required/);
    const [r] = await review(curator, id, 'changes', 'Accent fails contrast on dark.');
    expect(r!.s).toBe('draft');
    const [row] = await t.sql<
      { review_note: string }[]
    >`select review_note from systems where id = ${id}`;
    expect(row!.review_note).toBe('Accent fails contrast on dark.');
    const id2 = await systemInReview('nope');
    const [r2] = await review(curator, id2, 'reject', 'Too close to the original brand.');
    expect(r2!.s).toBe('rejected');
  });
});
