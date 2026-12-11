import { beforeEach, describe, expect, it } from 'vitest';
import { NonRetryableError, RedisQueue, runWorker, type RedisLike } from '../src/queue';

/**
 * In-memory fake of the Upstash client methods the driver uses. Each command is atomic and
 * yields to the event loop first, like a network round trip, so interleavings are exercised.
 * Values go through JSON like Upstash's automatic (de)serialization.
 */
class FakeRedis implements RedisLike {
  strings = new Map<string, string>();
  zsets = new Map<string, Map<string, number>>();
  sets = new Map<string, Set<string>>();
  lists = new Map<string, string[]>();
  hashes = new Map<string, Map<string, number>>();
  calls = 0;

  private async tick() {
    this.calls++;
    await new Promise<void>((r) => setImmediate(r));
  }
  private decode(raw: string): unknown {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  private z(key: string) {
    let m = this.zsets.get(key);
    if (!m) this.zsets.set(key, (m = new Map()));
    return m;
  }

  async get<T>(key: string): Promise<T | null> {
    await this.tick();
    const raw = this.strings.get(key);
    return raw === undefined ? null : (this.decode(raw) as T);
  }
  async set(key: string, value: unknown, opts?: { nx: true }): Promise<unknown> {
    await this.tick();
    if (opts?.nx && this.strings.has(key)) return null;
    this.strings.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    return 'OK';
  }
  async del(...keys: string[]): Promise<number> {
    await this.tick();
    return keys.filter((k) => this.strings.delete(k)).length;
  }
  async zadd(key: string, sm: { score: number; member: string }): Promise<number | null> {
    await this.tick();
    const m = this.z(key);
    const added = m.has(sm.member) ? 0 : 1;
    m.set(sm.member, sm.score);
    return added;
  }
  async zrange(
    key: string,
    min: number | '-inf',
    max: number | '+inf',
    opts: { byScore: true; offset: number; count: number },
  ): Promise<string[]> {
    await this.tick();
    const lo = min === '-inf' ? -Infinity : min;
    const hi = max === '+inf' ? Infinity : max;
    return [...this.z(key).entries()]
      .filter(([, s]) => s >= lo && s <= hi)
      .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
      .slice(opts.offset, opts.offset + opts.count)
      .map(([m]) => m);
  }
  async zrem(key: string, ...members: string[]): Promise<number> {
    await this.tick();
    const m = this.z(key);
    return members.filter((x) => m.delete(x)).length;
  }
  async sadd(key: string, member: string): Promise<number> {
    await this.tick();
    let s = this.sets.get(key);
    if (!s) this.sets.set(key, (s = new Set()));
    const had = s.has(member);
    s.add(member);
    return had ? 0 : 1;
  }
  async smembers(key: string): Promise<string[]> {
    await this.tick();
    return [...(this.sets.get(key) ?? [])];
  }
  async lpush(key: string, ...els: string[]): Promise<number> {
    await this.tick();
    const l = this.lists.get(key) ?? [];
    l.unshift(...els.reverse());
    this.lists.set(key, l);
    return l.length;
  }
  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    await this.tick();
    const l = this.lists.get(key) ?? [];
    return l.slice(start, stop === -1 ? undefined : stop + 1);
  }
  async lrem(key: string, _count: number, el: string): Promise<number> {
    await this.tick();
    const l = this.lists.get(key) ?? [];
    const kept = l.filter((x) => x !== el);
    this.lists.set(key, kept);
    return l.length - kept.length;
  }
  async hincrby(key: string, field: string, inc: number): Promise<number> {
    await this.tick();
    let h = this.hashes.get(key);
    if (!h) this.hashes.set(key, (h = new Map()));
    const v = (h.get(field) ?? 0) + inc;
    h.set(field, v);
    return v;
  }
  async hgetall(key: string): Promise<Record<string, unknown> | null> {
    await this.tick();
    const h = this.hashes.get(key);
    return h ? Object.fromEntries(h) : null;
  }
}

const T0 = Date.parse('2026-01-01T00:00:00Z');
let clock = T0;
let redis: FakeRedis;
const q = () => new RedisQueue(redis, { now: () => clock, random: () => 0.5 });

beforeEach(() => {
  clock = T0;
  redis = new FakeRedis();
});

describe('RedisQueue (fake Upstash client)', () => {
  it('duplicate enqueue with the same idempotency key is a no-op', async () => {
    const a = await q().enqueue('capture', { url: 'a' }, { idempotencyKey: 'k1' });
    const b = await q().enqueue('capture', { url: 'b' }, { idempotencyKey: 'k1' });
    expect(a.created).toBe(true);
    expect(b).toEqual({ id: a.id, created: false });
    expect((await q().get<{ url: string }>(a.id))?.payload.url).toBe('a');
    expect((await q().stats()).total).toBe(1);
  });

  it('a failing job retries with backoff then lands in dead after 3 attempts', async () => {
    const { id } = await q().enqueue('analyze', {});
    const delays: number[] = [];
    for (let attempt = 1; attempt <= 3; attempt++) {
      const job = await q().claim(['analyze'], 'w1');
      expect(job).toMatchObject({ id, attempts: attempt });
      expect(await q().claim(['analyze'], 'w2')).toBeNull();
      const r = await q().fail(id, `boom ${attempt}`, { costCents: 1 });
      if (attempt < 3) {
        if (r.status !== 'queued') throw new Error('expected retry');
        delays.push(r.runAfter.getTime() - clock);
        expect(await q().claim(['analyze'], 'w1')).toBeNull();
        clock = r.runAfter.getTime();
      } else {
        expect(r).toEqual({ status: 'dead' });
      }
    }
    expect(delays).toEqual([30_000, 120_000]);
    expect(await q().get(id)).toMatchObject({
      status: 'dead',
      attempts: 3,
      costCents: 3,
      error: 'boom 3',
    });
    expect(redis.lists.get('1press:q:dead')).toEqual([id]);
    const s = await q().stats();
    expect(s.byStatus).toMatchObject({ dead: 1, queued: 0, running: 0 });
  });

  it('non-retryable failure goes straight to dead', async () => {
    const { id } = await q().enqueue('capture', {});
    await q().claim(undefined, 'w');
    expect(await q().fail(id, 'nope', { retryable: false })).toEqual({ status: 'dead' });
  });

  it('records cost and timings on completion', async () => {
    const { id } = await q().enqueue('tag', {});
    clock += 1000;
    await q().claim(['tag'], 'w1');
    clock += 2000;
    expect(await q().complete(id, { costCents: 7, result: { ok: true } })).toBe(true);
    const rec = await q().get(id);
    expect(rec).toMatchObject({
      status: 'done',
      costCents: 7,
      result: { ok: true },
      lockedBy: null,
    });
    expect(rec?.timings).toMatchObject({ wait_ms: 1000, run_ms: 2000, total_ms: 3000 });
    expect(await q().complete(id)).toBe(false);
  });

  it('two concurrent claimers never get the same job', async () => {
    const N = 25;
    for (let i = 0; i < N; i++) await q().enqueue(i % 2 ? 'capture' : 'score', { i });
    const got: string[] = [];
    const drain = async (w: string) => {
      for (;;) {
        const job = await q().claim(undefined, w);
        if (!job) return;
        got.push(job.id);
      }
    };
    await Promise.all(['a', 'b', 'c', 'd'].map(drain));
    expect(got).toHaveLength(N);
    expect(new Set(got).size).toBe(N);
  });

  it('claims by priority and respects delay', async () => {
    const low = await q().enqueue('capture', {});
    const high = await q().enqueue('score', {}, { priority: 3 });
    const later = await q().enqueue('capture', {}, { priority: 9, delayMs: 1000 });
    expect((await q().claim(undefined, 'w'))?.id).toBe(high.id);
    expect((await q().claim(undefined, 'w'))?.id).toBe(low.id);
    expect(await q().claim(undefined, 'w')).toBeNull();
    clock += 1000;
    expect((await q().claim(['capture'], 'w'))?.id).toBe(later.id);
  });

  it('replayDead requeues dead jobs with attempts reset', async () => {
    const a = await q().enqueue('capture', {}, { maxAttempts: 1, appId: 'app-1' });
    const b = await q().enqueue('capture', {}, { maxAttempts: 1 });
    for (let i = 0; i < 2; i++) {
      const job = await q().claim(undefined, 'w');
      await q().fail(job!.id, 'x');
    }
    expect(await q().replayDead({ appId: 'app-1' })).toBe(1);
    expect(await q().get(a.id)).toMatchObject({ status: 'queued', attempts: 0, error: null });
    expect(redis.lists.get('1press:q:dead')).toEqual([b.id]);
    expect(await q().replayDead()).toBe(1);
    expect((await q().stats()).byStatus).toMatchObject({ queued: 2, dead: 0 });
  });

  it('recoverStuck requeues or kills jobs whose worker died', async () => {
    const a = await q().enqueue('capture', {});
    const b = await q().enqueue('capture', {}, { maxAttempts: 1 });
    await q().claim(undefined, 'gone');
    await q().claim(undefined, 'gone');
    clock += 60_000;
    expect(await q().recoverStuck(120_000)).toBe(0);
    clock += 61_000;
    expect(await q().recoverStuck(120_000)).toBe(2);
    expect((await q().get(a.id))?.status).toBe('queued');
    expect((await q().get(b.id))?.status).toBe('dead');
    expect(await q().complete(a.id)).toBe(false);
    expect((await q().claim(undefined, 'w'))?.attempts).toBe(2);
  });

  it('runWorker drives the redis driver the same way', async () => {
    await q().enqueue('ok', {});
    await q().enqueue('bad', {});
    const controller = new AbortController();
    const realClock = new RedisQueue(redis, { random: () => 0.5 });
    const done = runWorker({
      queue: realClock,
      pollMs: 5,
      signal: controller.signal,
      handlers: {
        ok: async () => ({ costCents: 1 }),
        bad: async () => {
          throw new NonRetryableError('blocked');
        },
      },
    });
    const until = Date.now() + 5000;
    while (Date.now() < until) {
      const s = await realClock.stats();
      if (s.byStatus.done === 1 && s.byStatus.dead === 1) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    controller.abort();
    expect(await done).toEqual({ completed: 1, failed: 1 });
  });
});
