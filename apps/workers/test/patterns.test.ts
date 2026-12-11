import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { createVersion, upsertApp, upsertScreen } from '../src/pipeline/publish';
import {
  FEATURED_MIN_AVG,
  loadPatterns,
  readCurated,
  rubricAvg,
  tokensFromDesignSystem,
  validatePattern,
  type CuratedPattern,
} from '../src/seed/patterns';
import { buildVariants, creditLine, PROMPT_TOOLS } from '../src/seed/prompt-stub';
import type { DesignSystem, StoredImage } from '../src/types';
import { freshDb } from './db';

const good: CuratedPattern = {
  app: 'acme',
  pageUrl: 'https://acme.test/pricing',
  theme: 'light',
  slug: 'acme-pricing-three-plans',
  title: 'Three plans with one highlighted',
  summary: 'Plans side by side, the middle one marked as the default choice.',
  screenType: 'pricing',
  structure: ['Top nav', 'Page title and billing toggle', 'Three plan cards', 'Comparison table'],
  why: [
    {
      title: 'One emphasis',
      body: 'Only the middle plan is filled.',
      principle: 'visual-hierarchy',
    },
    { title: 'Prices align', body: 'Prices share one baseline.', principle: 'grids' },
    { title: 'Few choices', body: 'Three plans keep the decision quick.', principle: 'laws-of-ux' },
  ],
  rubric: {
    hierarchy: 5,
    composition: 4,
    typography: 4,
    color: 4,
    copy: 4,
    craft: 5,
    originality: 3,
  },
  featured: true,
  callouts: [
    { x: 0.5, y: 0.2, label: 'The default plan is the only filled card' },
    { x: 0.2, y: 0.1, label: 'Billing toggle above the prices' },
    { x: 0.5, y: 0.6, label: 'Table repeats plan names as sticky headers' },
  ],
};

describe('validatePattern', () => {
  it('accepts a complete pattern', () => {
    expect(validatePattern(good)).toEqual([]);
  });
  it('enforces section 5 rules', () => {
    const bad = (p: Partial<CuratedPattern>) => validatePattern({ ...good, ...p });
    expect(bad({ why: good.why.slice(0, 2) })).toContain('why needs 3 to 5 points');
    expect(bad({ rubric: { ...good.rubric, craft: 6 } })).toContain(
      'rubric.craft must be an integer 1 to 5',
    );
    expect(bad({ rubric: { ...good.rubric, hierarchy: 3, craft: 3 } })[0]).toMatch(
      /^featured with rubric average/,
    );
    expect(bad({ callouts: good.callouts.slice(0, 2) })).toContain(
      'featured patterns need exactly 3 callouts',
    );
    expect(bad({ featured: false })).toContain('only featured patterns carry callouts');
    expect(bad({ summary: 'A stunning page.' })).toContain('hype word: stunning');
    expect(
      bad({ why: [...good.why.slice(0, 2), { ...good.why[2]!, principle: 'vibes' }] }),
    ).toContain('unknown principle "vibes"');
    expect(bad({ slug: 'other-pricing' })).toContain('slug must start with the app slug');
  });
});

const ds: DesignSystem = {
  palette: [
    { hex: '#ffffff', role: 'background', share: 0.6 },
    { hex: '#111111', role: 'text', share: 0.2 },
    { hex: '#5b45e0', role: 'accent', share: 0.05 },
    { hex: '#e3e1f0', role: 'border', share: 0.04 },
  ],
  fonts: [
    { family: 'Inter Display', role: 'heading', share: 0.2 },
    { family: 'Inter', role: 'body', share: 0.8 },
  ],
  typeScale: [
    { size: 48, count: 2 },
    { size: 16, count: 90 },
    { size: 14, count: 40 },
    { size: 20, count: 10 },
  ],
  weights: [400, 600],
  spacing: { base: 8, values: [1, 2, 8, 16, 24, 32] },
  radius: [12, 8, 8],
  shadows: [],
  components: [],
  dark: null,
};

describe('tokensFromDesignSystem', () => {
  it('maps roles, fonts, scale, spacing and radius', () => {
    const t = tokensFromDesignSystem(ds);
    expect(t.colors).toEqual({
      bg: '#ffffff',
      text: '#111111',
      accent: '#5b45e0',
      line: '#e3e1f0',
    });
    expect(t.fonts).toEqual({
      heading: '"Inter Display", system-ui, sans-serif',
      body: 'Inter, system-ui, sans-serif',
    });
    expect(t.typeScale).toEqual([14, 16, 20, 48]);
    expect(t.spacing).toEqual([8, 16, 24, 32]);
    expect(t.radius).toEqual([8, 12]);
  });
});

describe('curated seed patterns (P1-18 data check)', () => {
  const curated = readCurated();
  it('has at least 30 patterns, 10 of them pricing pages, with unique slugs', () => {
    expect(curated.length).toBeGreaterThanOrEqual(30);
    expect(curated.filter((p) => p.screenType === 'pricing').length).toBeGreaterThanOrEqual(10);
    expect(new Set(curated.map((p) => p.slug)).size).toBe(curated.length);
  });
  it.each(curated.map((p) => [p.slug, p] as const))('%s meets section 5', (_, p) => {
    expect(validatePattern(p)).toEqual([]);
    if (p.featured) expect(rubricAvg(p.rubric)).toBeGreaterThanOrEqual(FEATURED_MIN_AVG);
  });
  it('builds a credited prompt variant for every tool', () => {
    for (const p of curated) {
      const v = buildVariants({ ...p, appName: p.app, tokens: tokensFromDesignSystem(ds) });
      expect(Object.keys(v).sort()).toEqual([...PROMPT_TOOLS].sort());
      for (const text of Object.values(v))
        expect(text).toContain(creditLine({ ...p, appName: p.app }));
    }
  });
  it('features some but not most patterns', () => {
    const f = curated.filter((p) => p.featured).length;
    expect(f).toBeGreaterThanOrEqual(5);
    expect(f).toBeLessThanOrEqual(curated.length / 2);
  });
});

describe('loadPatterns', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  beforeAll(async () => {
    ({ sql, drop } = await freshDb());
  });
  afterAll(async () => drop());

  it('upserts published patterns with tokens, prompts, variants and featured_at', async () => {
    const appId = await upsertApp(sql, {
      slug: 'acme',
      name: 'Acme',
      url: 'https://acme.test',
      description: 'd',
      category: 'fintech',
      platforms: ['web'],
    });
    const versionId = await createVersion(sql, appId, ds);
    const image: StoredImage = {
      key: 'k',
      url: '/media/k.webp',
      width: 1440,
      height: 3000,
      bytes: 1,
      thumbs: {},
      blurDataUrl: '',
    };
    await upsertScreen(sql, {
      appId,
      versionId,
      pageUrl: good.pageUrl,
      viewport: 1440,
      theme: 'light',
      image,
      tags: {
        screenType: 'other',
        uiElements: [],
        styles: [],
        title: 't',
        altText: 'a',
        summary: 's',
        confidence: 0.5,
        tagger: 'heuristic',
      },
      ocrText: '',
      colors: [],
      tasteScore: 80,
      textEmbedding: null,
      imageEmbedding: null,
    });
    const missing = { ...good, slug: 'acme-missing-page', pageUrl: 'https://acme.test/nope' };
    const res = await loadPatterns(sql, [good, missing]);
    expect(res).toEqual({ upserted: [good.slug], missingScreens: [missing.slug] });
    // Idempotent, and un-featuring clears featured_at.
    await loadPatterns(sql, [good]);
    const [p] = await sql<
      {
        status: string;
        rubric_avg: number;
        featured: boolean;
        prompt: string;
        v: string[];
        accent: string;
        st: string;
      }[]
    >`select p.status, p.rubric_avg, p.featured_at is not null as featured, p.prompt,
        array(select jsonb_object_keys(p.prompt_variants)) as v, p.tokens->'colors'->>'accent' as accent, s.screen_type as st
      from public.patterns p join public.screens s on s.id = p.screen_id`;
    expect(p).toMatchObject({
      status: 'published',
      featured: true,
      accent: '#5b45e0',
      st: 'pricing',
    });
    expect(p!.rubric_avg).toBeCloseTo(4.14, 2);
    expect(p!.prompt).toContain('https://1press.com/p/acme-pricing-three-plans');
    expect(p!.v.sort()).toEqual([...PROMPT_TOOLS].sort());
    await loadPatterns(sql, [{ ...good, featured: false, callouts: [] }]);
    const [q] = await sql<
      { n: number; f: boolean }[]
    >`select count(*)::int as n, bool_or(featured_at is not null) as f from public.patterns`;
    expect(q).toEqual({ n: 1, f: false });
  });
});
