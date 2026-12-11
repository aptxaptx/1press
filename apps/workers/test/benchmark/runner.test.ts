import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, LOCAL_DATABASE_URL, type Sql } from '@1press/db';
import { migrate } from '@1press/db/migrate';
import { BRIEFS } from '@1press/taste/benchmark/briefs';
import { monthComplete, runMonth, sanitizeHtml, type Provider } from '../../src/benchmark/runner';
import { closeMonth, tick } from '../../src/benchmark/cli';
import { formatContext } from '../../src/benchmark/context';

const ADMIN = (process.env.DATABASE_URL || LOCAL_DATABASE_URL).replace(/\/[^/]+$/, '/postgres');

function fakeProvider(
  model: string,
  fail?: (prompt: string) => boolean,
): Provider & { calls: string[] } {
  const calls: string[] = [];
  return {
    model,
    provider: 'test',
    calls,
    async generate(prompt) {
      calls.push(prompt);
      if (fail?.(prompt)) throw new Error('provider down');
      return {
        html: '```html\n<html><body><h1>Hi</h1><script>alert(1)</script></body></html>\n```',
        inputTokens: 100,
        outputTokens: 200,
        costCents: 1.5,
      };
    },
  };
}

describe('benchmark runner', () => {
  let sql: Sql;
  let admin: Sql;
  let name = '';
  const rendered: string[] = [];
  const render = async (_html: string, o: { key: string }) => {
    rendered.push(o.key);
    return `/press/media/${o.key}`;
  };
  const context = async () => ({ text: 'Taste standard', refs: { source: 'standard' } });

  beforeAll(async () => {
    name = `onepress_test_bench_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
    admin = createDb(ADMIN, 1);
    await admin.unsafe(`create database ${name}`);
    const url = ADMIN.replace(/\/postgres$/, `/${name}`);
    await migrate(url);
    sql = createDb(url, 4);
  });
  afterAll(async () => {
    await sql.end();
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.end();
  });

  it('sanitizes model HTML before rendering', () => {
    const out = sanitizeHtml(
      '```html\n<img src="https://x.dev/a.png" onerror="x()"><link rel="stylesheet" href="https://f"><div style="background:url(https://x/y.png)">a</div><script>1</script>\n```',
    );
    expect(out).not.toMatch(/https?:|<script|onerror|<link/);
    expect(out).toContain('<div');
  });

  it('builds every brief with and without 1press, then resumes without redoing work', async () => {
    const p = fakeProvider(
      'Model A',
      (prompt) => prompt.includes('Screen: Checkout') && prompt.includes('1press'),
    );
    const briefs = BRIEFS.slice(0, 5);
    const first = await runMonth({
      sql,
      month: '2026-12',
      providers: [p],
      render,
      context,
      briefs,
    });
    expect(first).toMatchObject({ created: 9, failed: 1, skipped: 0 });
    expect(p.calls.filter((c) => c.includes('Design reference from 1press')).length).toBe(5);
    expect(p.calls.filter((c) => !c.includes('1press')).length).toBe(5);
    const [row] = await sql<
      { html: string; image_url: string; cost_cents: number; status: string }[]
    >`
      select html, image_url, cost_cents, status from benchmark_runs where brief_slug = 'pricing' and with_1press = false`;
    expect(row).toMatchObject({ status: 'done', cost_cents: 2 });
    expect(row!.html).not.toContain('<script');
    expect(row!.image_url).toMatch(/^\/press\/media\/benchmark\/2026-12\/[0-9a-f-]{36}\.webp$/);
    expect(row!.image_url).not.toMatch(/model/i);
    expect(await monthComplete(sql, '2026-12', ['Model A'], briefs)).toBe(false);

    const ok = fakeProvider('Model A');
    const second = await runMonth({
      sql,
      month: '2026-12',
      providers: [ok],
      render,
      context,
      briefs,
    });
    expect(second).toMatchObject({ created: 1, skipped: 9, failed: 0 });
    expect(ok.calls.length).toBe(1);
    expect(await monthComplete(sql, '2026-12', ['Model A'], briefs)).toBe(true);
  });

  it('respects the run limit', async () => {
    const p = fakeProvider('Model B');
    const r = await runMonth({
      sql,
      month: '2026-12',
      providers: [p],
      render,
      context,
      briefs: BRIEFS.slice(0, 5),
      limit: 3,
    });
    expect(r.created).toBe(3);
  });

  it('tick does nothing costly without providers and records the month as scheduled', async () => {
    const logs: string[] = [];
    const action = await tick({
      sql,
      now: new Date('2027-02-02T00:07:00Z'),
      providers: [],
      render,
      log: (m) => logs.push(m),
    });
    expect(action).toEqual({ kind: 'start-run', month: '2027-02' });
    expect(logs.join()).toMatch(/no model keys/);
    const [m] = await sql<
      { status: string }[]
    >`select status from benchmark_months where month = '2027-02'`;
    expect(m!.status).toBe('scheduled');
  });

  it('closes a month with a report computed from its votes', async () => {
    const runs = await sql<{ id: string; with_1press: boolean }[]>`
      select id, with_1press from benchmark_runs where month = '2026-12' and model = 'Model A' and brief_slug = 'pricing'`;
    const w = runs.find((r) => r.with_1press)!.id;
    const n = runs.find((r) => !r.with_1press)!.id;
    await sql`update benchmark_months set status = 'voting' where month = '2026-12'`;
    for (const [i, choice] of [w, w, n].entries()) {
      await sql`insert into benchmark_votes (visitor_hash, run_a, run_b, choice, is_pilot) values (${'v' + i}, ${w}, ${n}, ${choice}, true)`;
    }
    const r = await closeMonth(sql, '2026-12');
    expect(r.summary).toContain('won 67% of 3');
    const [m] = await sql<
      { status: string; published_at: Date | null }[]
    >`select status, published_at from benchmark_months where month = '2026-12'`;
    expect(m!.status).toBe('closed');
    expect(m!.published_at).not.toBeNull();
  });

  it('formats MCP-style context with credit', () => {
    const text = formatContext([
      {
        slug: 'stripe-pricing',
        title: 'Pricing with toggle',
        prompt: 'Use a toggle',
        tokens: { accent: '#635bff' },
        why: [{ title: 'One action', body: 'Clear.' }],
        app_name: 'Stripe',
      },
    ]);
    expect(text).toContain('credited on 1press.com/p/stripe-pricing');
    expect(text).toContain('Taste standard');
  });
});
