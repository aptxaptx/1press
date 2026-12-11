import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { freshDb } from './db';
import {
  appStore,
  awwwards,
  awwwardsSiteUrl,
  googlePlay,
  guessCategory,
  mergeCandidates,
  normalizeUrl,
  priorityOf,
  productHunt,
  runDiscover,
  showHn,
  siteInspire,
  ycLaunches,
} from '../src/discover';

const fx = (f: string) =>
  readFileSync(new URL(`./fixtures/discover/${f}`, import.meta.url), 'utf8');

describe('adapters on recorded fixtures', () => {
  it('product hunt atom feed', () => {
    const c = productHunt.parse(fx('producthunt.xml'));
    expect(c).toHaveLength(5);
    expect(c[0]).toMatchObject({
      source: 'producthunt',
      name: 'Solar Mini 4.5 by Upstage',
      url: null,
      category: 'ai',
    });
    expect(c[0]!.sourceUrl).toMatch(/^https:\/\/www\.producthunt\.com\/r\/p\/\d+/);
    expect(c[0]!.popularity).toBeGreaterThan(c[4]!.popularity);
  });
  it('show hn via algolia', () => {
    const c = showHn.parse(fx('hn.json'));
    expect(c.length).toBeGreaterThan(0);
    expect(c[0]!.name).not.toMatch(/^Show HN/);
    expect(c[0]!.url).toMatch(/^https?:\/\//);
  });
  it('yc launches', () => {
    const c = ycLaunches.parse(fx('yc.json'));
    expect(c[0]).toMatchObject({ source: 'yc', name: 'Alrighty', url: 'https://alrighty.me' });
  });
  it('awwwards list and detail page', () => {
    const c = awwwards.parse(fx('awwwards.html'));
    expect(c.length).toBeGreaterThanOrEqual(3);
    expect(c[0]!.sourceUrl).toMatch(/^https:\/\/www\.awwwards\.com\/sites\//);
    expect(awwwardsSiteUrl(fx('awwwards-site.html'))).toBe('https://www.arcmarumo.com/');
  });
  it('siteinspire dedupes thumbnails', () => {
    expect(siteInspire.parse(fx('siteinspire.html')).map((c) => c.name)).toEqual([
      'Studio North',
      'Field Notes',
    ]);
  });
  it('app store and google play', () => {
    const a = appStore.parse(fx('appstore.json'));
    expect(a[0]).toMatchObject({ platform: 'ios', name: 'ChatGPT' });
    const g = googlePlay.parse(fx('googleplay.html'));
    expect(g.length).toBe(8);
    expect(g[0]!.platform).toBe('android');
  });
});

describe('ranking', () => {
  it('normalizes urls for dedupe', () => {
    expect(normalizeUrl('http://WWW.Acme.com/?utm_source=ph&x=1#top')).toBe('https://acme.com?x=1');
    expect(normalizeUrl('https://acme.com/app/')).toBe('https://acme.com/app');
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
  });
  it('merges across sources and drops aggregators', () => {
    const m = mergeCandidates([
      {
        source: 'showhn',
        name: 'Acme',
        url: 'https://acme.com/',
        sourceUrl: 'hn',
        category: null,
        platform: 'web',
        popularity: 0.4,
      },
      {
        source: 'yc',
        name: 'Acme Inc',
        url: 'https://www.acme.com',
        sourceUrl: 'yc',
        category: 'ai',
        platform: 'web',
        popularity: 0.9,
      },
      {
        source: 'showhn',
        name: 'Repo',
        url: 'https://github.com/x/y',
        sourceUrl: 'hn2',
        category: null,
        platform: 'web',
        popularity: 1,
      },
    ]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({
      url: 'https://acme.com',
      sources: ['showhn', 'yc'],
      popularity: 0.9,
      category: 'ai',
    });
  });
  it('boosts thin categories and multi-source candidates', () => {
    const cov = new Map([
      ['fintech', 10],
      ['ai', 1],
    ]);
    expect(priorityOf(0.5, 1, 'ai', cov)).toBeGreaterThan(priorityOf(0.5, 1, 'fintech', cov));
    expect(priorityOf(0.5, 3, 'ai', cov)).toBeGreaterThan(priorityOf(0.5, 1, 'ai', cov));
  });
  it('guesses categories from text', () => {
    expect(guessCategory('Self-host Supabase on your VPS')).toBe('dev-tools');
    expect(guessCategory('A smart inbox for email')).toBe('productivity');
  });
});

describe('runDiscover', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  beforeAll(async () => {
    ({ sql, drop } = await freshDb());
  });
  afterAll(async () => drop());

  it('writes ranked candidates from fixtures and is idempotent', async () => {
    const files: Record<string, string> = {
      [ycLaunches.feedUrl]: fx('yc.json'),
      [showHn.feedUrl]: fx('hn.json'),
      [awwwards.feedUrl]: fx('awwwards.html'),
    };
    const fetchText = async (u: string) => {
      if (files[u]) return files[u]!;
      if (u.startsWith('https://www.awwwards.com/sites/')) return fx('awwwards-site.html');
      throw new Error(`offline: ${u}`);
    };
    const adapters = [ycLaunches, showHn, awwwards, appStore];
    const r = await runDiscover(sql, { fetchText, adapters });
    expect(r.bySource['appstore']!.error).toMatch(/offline/);
    expect(r.upserted).toBeGreaterThan(3);
    const rows = await sql<
      { url: string; priority: number }[]
    >`select url, priority from public.explorer_candidates order by priority desc`;
    expect(rows.length).toBe(r.upserted);
    expect(rows.some((x) => x.url === 'https://arcmarumo.com')).toBe(true);
    await runDiscover(sql, { fetchText, adapters });
    const [n] = await sql`select count(*)::int as n from public.explorer_candidates`;
    expect(n!.n).toBe(rows.length);
  });
});
