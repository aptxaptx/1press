import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { runEval, sampleKey } from '../src/gold/eval';
import { accuracy, regression, sampleForLabeling } from '../src/gold/metrics';
import { createVersion, upsertApp, upsertScreen } from '../src/pipeline/publish';
import { createLocalStorage } from '../src/storage';
import { freshDb } from './db';

describe('gold metrics', () => {
  it('scores screen type accuracy and micro element precision, recall and F1', () => {
    const a = accuracy([
      {
        gold: { screenType: 'pricing', uiElements: ['navbar', 'pricing-table'] },
        predicted: { screenType: 'pricing', uiElements: ['navbar', 'footer'] },
      },
      {
        gold: { screenType: 'sign-in', uiElements: ['form'] },
        predicted: { screenType: 'sign-up', uiElements: ['form'] },
      },
      {
        gold: { screenType: 'sign-in', uiElements: [] },
        predicted: { screenType: 'sign-up', uiElements: [] },
      },
    ]);
    expect(a).toMatchObject({
      labels: 3,
      screenTypeAccuracy: 0.333,
      elementsPrecision: 0.667,
      elementsRecall: 0.667,
      elementsF1: 0.667,
    });
    expect(a.confusions).toEqual([{ gold: 'sign-in', predicted: 'sign-up', count: 2 }]);
    expect(accuracy([]).labels).toBe(0);
  });
  it('flags drops beyond the tolerance only', () => {
    const base = accuracy([
      {
        gold: { screenType: 'a', uiElements: ['x'] },
        predicted: { screenType: 'a', uiElements: ['x'] },
      },
    ]);
    expect(regression(null, base)).toEqual([]);
    expect(regression(base, { ...base, screenTypeAccuracy: 0.99 })).toEqual([]);
    expect(regression(base, { ...base, screenTypeAccuracy: 0.9, elementsF1: 0.5 })).toHaveLength(2);
  });
  it('samples across screen types and apps', () => {
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `p${i}`,
        screenType: 'pricing',
        appId: i < 5 ? 'a' : 'b',
      })),
      { id: 's0', screenType: 'sign-in', appId: 'a' },
      { id: 'h0', screenType: 'home', appId: 'c' },
    ];
    const picked = sampleForLabeling(rows, 4).map((r) => r.id);
    expect(picked).toEqual(['p0', 's0', 'h0', 'p5']);
  });
});

describe('runEval', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let dir: string;
  beforeAll(async () => {
    ({ sql, drop } = await freshDb());
    dir = await mkdtemp(path.join(os.tmpdir(), '1press-gold-'));
  });
  afterAll(async () => {
    await drop();
    await rm(dir, { recursive: true, force: true });
  });

  it('returns null without labels, then records an eval with the heuristic tagger', async () => {
    const store = createLocalStorage(dir, '/media');
    expect(await runEval(sql, store, { live: false })).toBeNull();
    const appId = await upsertApp(sql, {
      slug: 'acme',
      name: 'Acme',
      url: 'https://acme.test',
      description: '',
      category: 'other',
      platforms: ['web'],
    });
    const versionId = await createVersion(sql, appId, {
      palette: [],
      fonts: [],
      typeScale: [],
      weights: [],
      spacing: { base: null, values: [] },
      radius: [],
      shadows: [],
      components: [],
      dark: null,
    });
    const key = 'screens/acme/abc/1440-light-full.webp';
    const url = await store.put(key, Buffer.from('x'), 'image/webp');
    const id = await upsertScreen(sql, {
      appId,
      versionId,
      pageUrl: 'https://acme.test/pricing',
      viewport: 1440,
      theme: 'light',
      image: { key, url, width: 1440, height: 900, bytes: 1, thumbs: {}, blurDataUrl: '' },
      tags: {
        screenType: 'pricing',
        uiElements: [],
        styles: [],
        title: 'Acme pricing page',
        altText: '',
        summary: '',
        confidence: 0.8,
        tagger: 'heuristic',
      },
      ocrText: 'Pricing Free $0 per month Pro $10 per month Compare plans',
      colors: [],
      tasteScore: 80,
      textEmbedding: null,
      imageEmbedding: null,
    });
    expect(sampleKey(key)).toBe('screens/acme/abc/sample.json');
    await sql`insert into public.gold_labels (screen_id, screen_type, ui_elements) values (${id}, 'pricing', '{}')`;
    const r = await runEval(sql, store, { live: false });
    expect(r).toMatchObject({ labels: 1, tagger: 'heuristic', model: null, regressions: [] });
    const [row] = await sql<
      { labels: number; tagger: string }[]
    >`select labels, tagger from public.tagging_evals`;
    expect(row).toEqual({ labels: 1, tagger: 'heuristic' });
  });
});
