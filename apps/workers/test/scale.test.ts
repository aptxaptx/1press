import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { pageOutcomes } from '../src/pipeline/handlers';
import { explorerReport } from '../src/scale/report';
import { buildPlan } from '../src/scale/run';
import { SEED_APPS } from '../src/seed/apps';
import { WAVE2_APPS } from '../src/seed/wave2';
import { WAVE3_APPS } from '../src/seed/wave3';
import { freshDb } from './db';

describe('page outcomes', () => {
  it('separates policy skips from capture failures', () => {
    const r = pageOutcomes([
      { ok: true },
      { ok: false, error: 'robots' },
      { ok: false, error: 'redirected off-site to https://x' },
      { ok: false, error: 'near-duplicate of https://a' },
      { ok: false, error: 'HTTP 404' },
      { ok: false, error: 'Blocked URL https://x/a: disallowed by robots.txt' },
      { ok: false, error: 'page.goto: Timeout 30000ms exceeded' },
    ]);
    expect(r).toEqual({
      ok: 1,
      skipped: 5,
      failed: 1,
      errors: ['page.goto: Timeout 30000ms exceeded'],
      skipReasons: {
        robots: 2,
        'redirected off-site': 1,
        'near-duplicate': 1,
        'HTTP 404': 1,
      },
    });
  });
});

describe('wave 2 and 3 lists', () => {
  it('have unique slugs and hosts that do not repeat earlier lists', () => {
    const all = [...SEED_APPS, ...WAVE2_APPS, ...WAVE3_APPS];
    expect(new Set(all.map((a) => a.slug)).size).toBe(all.length);
    expect(new Set(all.map((a) => new URL(a.url).hostname.replace(/^www\./, ''))).size).toBe(
      all.length,
    );
  });
});

describe('scale run', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  beforeAll(async () => {
    ({ sql, drop } = await freshDb());
  });
  afterAll(async () => drop());

  it('pads the list with discovered candidates, skipping shared hosts and known sites', async () => {
    await sql`insert into public.explorer_candidates (url, name, platform, priority) values
      ('https://someone.github.io', 'Someone', 'web', 0.99),
      ('https://figma.com', 'Figma again', 'web', 0.98),
      ('https://acme-studio.com', 'Acme Studio', 'web', 0.5),
      ('https://beta.dev', 'Beta', 'web', 0.4)`;
    const base = SEED_APPS.length + WAVE2_APPS.length + WAVE3_APPS.length;
    const plan = await buildPlan(sql, Math.ceil((base + 2) / 1.15), 10);
    const extra = plan.slice(base);
    expect(extra.map((j) => j.app.slug)).toEqual(['acme-studio', 'beta']);
    expect(extra[0]!.candidateId).toBeDefined();
    expect(plan.every((j) => j.maxPages === 10)).toBe(true);
  });

  it('reports counts, failure rate and problems against the targets', async () => {
    await sql`insert into public.explorer_jobs (kind, stage, status, payload, result, cost_cents) values
      ('explore', 'explore', 'done', '{"app":{"slug":"a"}}', '{"pages":{"ok":9,"skipped":3,"failed":1}}', 5),
      ('explore', 'explore', 'dead', '{"app":{"slug":"b"}}', null, 0)`;
    const r = await explorerReport(sql, { apps: 1, screens: 1, flows: 0, maxFailureRate: 0.1 });
    expect(r.pages).toEqual({ ok: 9, skipped: 3, failed: 2 });
    expect(r.deadJobs).toBe(1);
    expect(r.failureRate).toBe(0.182);
    expect(r.costCents).toBe(5);
    expect(r.problems).toEqual([
      '0 apps (target 1)',
      '0 screens (target about 1)',
      'capture failure rate 0.182 (target under 0.1)',
    ]);
  });
});
