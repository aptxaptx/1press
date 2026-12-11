import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { freshDb } from './db';
import { NonRetryableError, PgQueue, backoffMs, runWorker, type Job } from '../src/queue';

let sql: Sql;
let drop: () => Promise<void>;
let clock = 0;
const T0 = Date.parse('2026-01-01T00:00:00Z');
const q = () => new PgQueue(sql, { now: () => clock, random: () => 0.5 });

beforeAll(async () => {
  const f = await freshDb();
  sql = f.sql;
  drop = f.drop;
});
afterAll(async () => {
  await drop?.();
});
beforeEach(async () => {
  clock = T0;
  await sql`delete from public.explorer_jobs`;
});

describe('PgQueue', () => {
  it('backoff grows 30s * 4^(n-1), capped, with jitter', () => {
    expect(backoffMs(1, () => 0.5)).toBe(30_000);
    expect(backoffMs(2, () => 0.5)).toBe(120_000);
    expect(backoffMs(3, () => 0.5)).toBe(480_000);
    expect(backoffMs(10, () => 0.5)).toBe(3_600_000);
    expect(backoffMs(1, () => 0)).toBe(24_000);
    expect(backoffMs(1, () => 1)).toBe(36_000);
  });

  it('duplicate enqueue with the same idempotency key is a no-op', async () => {
    const a = await q().enqueue(
      'capture',
      { url: 'https://linear.app' },
      { idempotencyKey: 'capture:linear' },
    );
    const b = await q().enqueue(
      'capture',
      { url: 'https://other' },
      { idempotencyKey: 'capture:linear' },
    );
    expect(a.created).toBe(true);
    expect(b).toEqual({ id: a.id, created: false });
    const rows = await sql<{ n: number }[]>`select count(*)::int as n from public.explorer_jobs`;
    expect(rows[0]?.n).toBe(1);
    expect((await q().get<{ url: string }>(a.id))?.payload.url).toBe('https://linear.app');
    // No key: every enqueue is a new job.
    await q().enqueue('capture', {});
    await q().enqueue('capture', {});
    expect((await q().stats()).total).toBe(3);
  });

  it('a failing job retries with backoff then lands in dead after 3 attempts', async () => {
    const { id } = await q().enqueue('analyze', { n: 1 });
    const delays: number[] = [];
    for (let attempt = 1; attempt <= 3; attempt++) {
      const job = await q().claim(['analyze'], 'w1');
      expect(job?.id).toBe(id);
      expect(job?.attempts).toBe(attempt);
      // Not claimable again while running.
      expect(await q().claim(['analyze'], 'w2')).toBeNull();
      const r = await q().fail(id, `boom ${attempt}`, { costCents: 2 });
      if (attempt < 3) {
        expect(r.status).toBe('queued');
        if (r.status !== 'queued') throw new Error('unreachable');
        delays.push(r.runAfter.getTime() - clock);
        // Not ready before the backoff elapses.
        expect(await q().claim(['analyze'], 'w1')).toBeNull();
        clock = r.runAfter.getTime();
      } else {
        expect(r.status).toBe('dead');
      }
    }
    expect(delays).toEqual([30_000, 120_000]);
    const rec = await q().get(id);
    expect(rec?.status).toBe('dead');
    expect(rec?.attempts).toBe(3);
    expect(rec?.error).toBe('boom 3');
    expect(rec?.costCents).toBe(6);
    expect(rec?.timings.attempts).toHaveLength(3);
    expect(rec?.timings.finished_at).toBe(clock);
    clock += 10 * 3_600_000;
    expect(await q().claim(undefined, 'w1')).toBeNull();
    expect((await q().stats()).byStatus.dead).toBe(1);
  });

  it('non-retryable failure goes straight to dead', async () => {
    const { id } = await q().enqueue('capture', {});
    await q().claim(undefined, 'w1');
    expect(await q().fail(id, 'robots.txt disallows', { retryable: false })).toEqual({
      status: 'dead',
    });
    expect((await q().get(id))?.attempts).toBe(1);
  });

  it('records cost and timings on completion', async () => {
    const { id } = await q().enqueue('tag', { screen: 's1' });
    clock += 1500;
    const job = await q().claim(['tag'], 'w1');
    expect(job?.id).toBe(id);
    const running = await q().get(id);
    expect(running?.status).toBe('running');
    expect(running?.lockedBy).toBe('w1');
    clock += 4000;
    expect(await q().complete(id, { costCents: 3, result: { tags: ['pricing'] } })).toBe(true);
    const rec = await q().get(id);
    expect(rec?.status).toBe('done');
    expect(rec?.costCents).toBe(3);
    expect(rec?.result).toEqual({ tags: ['pricing'] });
    expect(rec?.lockedBy).toBeNull();
    expect(rec?.timings).toMatchObject({
      queued_at: T0,
      started_at: T0 + 1500,
      finished_at: T0 + 5500,
      wait_ms: 1500,
      run_ms: 4000,
      total_ms: 5500,
    });
    // Completing twice is refused.
    expect(await q().complete(id)).toBe(false);
  });

  it('cost accumulates across a failed attempt and a success', async () => {
    const { id } = await q().enqueue('tag', {});
    await q().claim(['tag'], 'w1');
    const r = await q().fail(id, 'rate limited', { costCents: 4 });
    if (r.status !== 'queued') throw new Error('expected retry');
    clock = r.runAfter.getTime();
    await q().claim(['tag'], 'w1');
    await q().complete(id, { costCents: 5 });
    const rec = await q().get(id);
    expect(rec?.costCents).toBe(9);
    expect(rec?.timings.attempts?.map((a) => a.ok)).toEqual([false, true]);
  });

  it('two concurrent claimers never get the same job (SKIP LOCKED)', async () => {
    const N = 30;
    for (let i = 0; i < N; i++) await q().enqueue('capture', { i });
    const a = new PgQueue(sql, { now: () => clock });
    const b = new PgQueue(sql, { now: () => clock });
    const got: string[] = [];
    const drain = async (queue: PgQueue, w: string) => {
      for (;;) {
        const job = await queue.claim(['capture'], w);
        if (!job) return;
        got.push(job.id);
      }
    };
    await Promise.all([drain(a, 'a'), drain(b, 'b'), drain(a, 'a2'), drain(b, 'b2')]);
    expect(got).toHaveLength(N);
    expect(new Set(got).size).toBe(N);
  });

  it('claims by priority, then run_after, and filters by kind', async () => {
    const low = await q().enqueue('capture', {}, { priority: 0 });
    const high = await q().enqueue('capture', {}, { priority: 5 });
    const other = await q().enqueue('score', {}, { priority: 9 });
    const later = await q().enqueue('capture', {}, { priority: 10, delayMs: 60_000 });
    expect((await q().claim(['capture'], 'w'))?.id).toBe(high.id);
    expect((await q().claim(['capture'], 'w'))?.id).toBe(low.id);
    expect(await q().claim(['capture'], 'w')).toBeNull();
    expect((await q().claim(undefined, 'w'))?.id).toBe(other.id);
    clock += 60_000;
    expect((await q().claim(['capture'], 'w'))?.id).toBe(later.id);
  });

  it('replayDead requeues dead jobs with attempts reset', async () => {
    const a = await q().enqueue('capture', {}, { maxAttempts: 1 });
    const b = await q().enqueue('analyze', {}, { maxAttempts: 1 });
    for (let i = 0; i < 2; i++) {
      const job = await q().claim(undefined, 'w');
      await q().fail(job!.id, 'x');
    }
    expect((await q().stats()).byStatus.dead).toBe(2);
    expect(await q().replayDead({ kind: 'capture' })).toBe(1);
    const rec = await q().get(a.id);
    expect(rec).toMatchObject({ status: 'queued', attempts: 0, error: null });
    expect((await q().claim(undefined, 'w'))?.id).toBe(a.id);
    expect(await q().replayDead({ ids: [] })).toBe(0);
    expect(await q().replayDead({ ids: [b.id] })).toBe(1);
    expect((await q().get(b.id))?.status).toBe('queued');
    const stats = await q().stats();
    expect(stats.byKind.analyze?.queued).toBe(1);
    expect(stats.byKind.capture?.running).toBe(1);
  });

  it('recoverStuck requeues jobs whose worker died, and kills them when out of attempts', async () => {
    const a = await q().enqueue('capture', {});
    const b = await q().enqueue('capture', {}, { maxAttempts: 1 });
    await q().claim(undefined, 'dead-worker');
    await q().claim(undefined, 'dead-worker');
    clock += 5 * 60_000;
    expect(await q().recoverStuck(10 * 60_000)).toBe(0);
    clock += 6 * 60_000;
    expect(await q().recoverStuck(10 * 60_000)).toBe(2);
    expect((await q().get(a.id))?.status).toBe('queued');
    expect((await q().get(b.id))?.status).toBe('dead');
    expect((await q().get(a.id))?.error).toContain('dead-worker');
    // A late complete from the dead worker is ignored.
    expect(await q().complete(a.id)).toBe(false);
    expect((await q().claim(undefined, 'w2'))?.attempts).toBe(2);
  });

  it('runWorker runs handlers, retries errors and sends NonRetryableError to dead', async () => {
    const ok = await q().enqueue('ok', { v: 2 });
    const bad = await q().enqueue('bad', {});
    const flaky = await q().enqueue('flaky', {});
    const seen: string[] = [];
    const controller = new AbortController();
    const realQ = new PgQueue(sql);
    const summary = runWorker({
      queue: realQ,
      concurrency: 2,
      pollMs: 10,
      signal: controller.signal,
      handlers: {
        ok: async (job: Job<{ v: number }>) => {
          seen.push(job.kind);
          return { costCents: job.payload.v, result: { doubled: job.payload.v * 2 } };
        },
        bad: async () => {
          seen.push('bad');
          throw new NonRetryableError('page is behind a login');
        },
        flaky: async () => {
          seen.push('flaky');
          throw new Error('timeout');
        },
      },
    });
    const until = Date.now() + 10_000;
    while (Date.now() < until) {
      const s = await realQ.stats();
      if (s.byStatus.done === 1 && s.byStatus.dead === 1 && s.byStatus.queued === 1) break;
      await new Promise((r) => setTimeout(r, 20));
    }
    controller.abort();
    const res = await summary;
    expect(res).toEqual({ completed: 1, failed: 2 });
    expect((await realQ.get(ok.id))?.result).toEqual({ doubled: 4 });
    expect(await realQ.get(bad.id)).toMatchObject({
      status: 'dead',
      error: 'NonRetryableError: page is behind a login',
    });
    expect(await realQ.get(flaky.id)).toMatchObject({
      status: 'queued',
      attempts: 1,
      error: 'timeout',
    });
    expect(seen.sort()).toEqual(['bad', 'flaky', 'ok']);
  });
});
