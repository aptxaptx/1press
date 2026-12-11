import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { PgQueue } from '../src/queue';
import { replay, replayFilter } from '../src/ops/replay';
import { desiredMachines, flyMachines, planScale, scaleOnce, type Machine } from '../src/ops/scale';
import { freshDb } from './db';

const stats = (queued: number, running: number) => ({
  byStatus: { queued, running, done: 0, failed: 0, dead: 0 },
});

describe('worker scaling', () => {
  it('sizes machines to ready plus running jobs within bounds', () => {
    const p = { min: 0, max: 8, jobsPerMachine: 2 };
    expect(desiredMachines(stats(0, 0), p)).toBe(0);
    expect(desiredMachines(stats(3, 0), p)).toBe(2);
    expect(desiredMachines(stats(1, 2), p)).toBe(2);
    expect(desiredMachines(stats(500, 0), p)).toBe(8);
    expect(desiredMachines(stats(0, 0), { ...p, min: 1 })).toBe(1);
  });
  it('starts stopped workers, stops extras, ignores other process groups', () => {
    const m = (id: string, state: string, group = 'worker'): Machine => ({ id, state, group });
    const fleet = [
      m('a', 'started'),
      m('b', 'stopped'),
      m('c', 'stopped'),
      m('s', 'started', 'scaler'),
    ];
    expect(planScale(fleet, 3)).toEqual({
      desired: 3,
      running: 1,
      start: ['b', 'c'],
      stop: [],
      missing: 0,
    });
    expect(planScale(fleet, 5).missing).toBe(2);
    expect(planScale(fleet, 0).stop).toEqual(['a']);
  });
  it('calls the Fly Machines API', async () => {
    const calls: string[] = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      if (url.endsWith('/machines'))
        return new Response(
          JSON.stringify([
            { id: 'w1', state: 'stopped', config: { metadata: { fly_process_group: 'worker' } } },
            { id: 's1', state: 'started', config: { metadata: { fly_process_group: 'scaler' } } },
          ]),
        );
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    const api = flyMachines('onepress-workers', 't', fetcher);
    const q = { stats: async () => stats(2, 0) } as unknown as PgQueue;
    const plan = await scaleOnce(q, api);
    expect(plan).toMatchObject({ desired: 1, start: ['w1'], dry: false });
    expect(calls).toEqual([
      'GET https://api.machines.dev/v1/apps/onepress-workers/machines',
      'POST https://api.machines.dev/v1/apps/onepress-workers/machines/w1/start',
    ]);
    expect((await scaleOnce(q, null)).dry).toBe(true);
  });
});

describe('dead-letter replay', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  beforeAll(async () => {
    ({ sql, drop } = await freshDb());
  });
  afterAll(async () => drop());

  it('parses filters', () => {
    expect(replayFilter(['--kind', 'explore', '--id', 'a', '--id', 'b', '--dry-run'])).toEqual({
      filter: { kind: 'explore', ids: ['a', 'b'] },
      dryRun: true,
    });
    expect(() => replayFilter(['--nope'])).toThrow();
  });
  it('requeues dead jobs of a kind, after a dry run that changes nothing', async () => {
    const q = new PgQueue(sql);
    for (const kind of ['explore', 'explore', 'recrawl']) {
      const { id } = await q.enqueue(kind, {}, { maxAttempts: 1 });
      await q.claim([kind], 'w');
      await q.fail(id, 'boom');
    }
    expect(await replay(q, ['--kind', 'explore', '--dry-run'])).toEqual({ dead: 2, replayed: 0 });
    expect(await replay(q, ['--kind', 'explore'])).toEqual({ dead: 2, replayed: 2 });
    const s = await q.stats();
    expect([s.byKind.explore?.queued, s.byKind.recrawl?.dead]).toEqual([2, 1]);
  });
});

describe('deploy config lint', () => {
  const toml = readFileSync(new URL('../fly.toml', import.meta.url), 'utf8');
  const docker = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    scripts: Record<string, string>;
    dependencies: Record<string, string>;
  };
  it('runs worker and scaler processes from package scripts, with no public service', () => {
    expect(toml).toMatch(/^app = "onepress-workers"$/m);
    expect(toml).toMatch(/^\s+worker = "pnpm worker"$/m);
    expect(toml).toMatch(/^\s+scaler = "pnpm scale"$/m);
    expect(pkg.scripts.worker).toBeDefined();
    expect(pkg.scripts.scale).toBe('tsx src/ops/scaler.ts');
    expect(toml).not.toMatch(/http_service|\[\[services\]\]/);
  });
  it('drains on SIGINT with time for a long job', () => {
    expect(toml).toMatch(/^kill_signal = "SIGINT"$/m);
    expect(Number(/^kill_timeout = (\d+)$/m.exec(toml)?.[1])).toBeGreaterThanOrEqual(120);
  });
  it('gives Chromium enough memory and pins Playwright to the lockfile version', () => {
    expect(toml).toMatch(/processes = \["worker"\][^[]*memory = "4gb"/);
    expect(docker).toMatch(/npx playwright install --with-deps chromium/);
    expect(docker).toMatch(/ffmpeg/);
    expect(docker).toMatch(/^USER worker$/m);
    expect(docker).toMatch(/pnpm install --frozen-lockfile/);
  });
});
