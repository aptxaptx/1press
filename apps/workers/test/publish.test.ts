import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '@1press/db';
import { freshDb } from './db';
import {
  createVersion,
  latestVersion,
  upsertApp,
  upsertFlow,
  upsertScreen,
} from '../src/pipeline/publish';
import type { DesignSystem, ScreenTags, StoredImage } from '../src/types';

let sql: Sql;
let drop: () => Promise<void>;
beforeAll(async () => {
  ({ sql, drop } = await freshDb());
});
afterAll(async () => drop());

const ds: DesignSystem = {
  palette: [],
  fonts: [],
  typeScale: [],
  weights: [400],
  spacing: { base: 4, values: [4, 8] },
  radius: [8],
  shadows: [],
  components: [],
  dark: null,
};
const image: StoredImage = {
  key: 'k',
  url: '/media/k.webp',
  width: 1440,
  height: 3000,
  bytes: 1000,
  thumbs: { 320: '/media/k-320.webp', 640: '/media/k-640.webp' },
  blurDataUrl: 'data:image/webp;base64,AA',
};
const tags: ScreenTags = {
  screenType: 'pricing',
  uiElements: ['navbar', 'pricing-table'],
  styles: ['minimal'],
  title: 'Acme pricing page',
  altText: 'Acme pricing page with plan cards',
  summary: 'Three plans.',
  confidence: 0.8,
  tagger: 'heuristic',
};
const emb = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0));

describe('publish', () => {
  it('upserts app, version, screens and flow idempotently with credit', async () => {
    const app = {
      slug: 'acme',
      name: 'Acme',
      url: 'https://acme.test/home',
      description: 'd',
      category: 'fintech',
      platforms: ['web'],
    };
    const appId = await upsertApp(sql, app);
    expect(await upsertApp(sql, app)).toBe(appId);
    const [a] = await sql`select credit_name, credit_url from public.apps where id = ${appId}`;
    expect(a).toMatchObject({ credit_name: 'Acme', credit_url: 'https://acme.test' });

    const versionId = await createVersion(sql, appId, ds);
    expect((await latestVersion(sql, appId))?.id).toBe(versionId);
    const input = {
      appId,
      versionId,
      pageUrl: 'https://acme.test/pricing',
      viewport: 1440,
      theme: 'light' as const,
      image,
      tags,
      ocrText: 'Pro $10 per month',
      colors: ['#ffffff'],
      tasteScore: 80,
      textEmbedding: emb(384),
      imageEmbedding: emb(512),
    };
    const s1 = await upsertScreen(sql, input);
    const s2 = await upsertScreen(sql, { ...input, tasteScore: 82 });
    expect(s2).toBe(s1);
    const [row] =
      await sql`select screen_type, taste_score, thumb_url, source, status, vector_dims(text_embedding) as t, vector_dims(image_embedding) as i from public.screens where id = ${s1}`;
    expect(row).toMatchObject({
      screen_type: 'pricing',
      taste_score: 82,
      thumb_url: '/media/k-640.webp',
      source: 'explorer',
      status: 'published',
      t: 384,
      i: 512,
    });
    const [hit] =
      await sql`select count(*)::int as n from public.screens where search @@ plainto_tsquery('english', 'pricing month')`;
    expect(hit!.n).toBe(1);

    const f = {
      appId,
      slug: 'acme-sign-up',
      name: 'Sign up',
      flowType: 'sign-up',
      screenIds: [s1],
      stepNotes: ['n'],
    };
    const f1 = await upsertFlow(sql, f);
    expect(await upsertFlow(sql, f)).toBe(f1);
  });

  it('stores null embeddings when models are unavailable', async () => {
    const appId = await upsertApp(sql, {
      slug: 'b',
      name: 'B',
      url: 'https://b.test',
      description: 'd',
      category: 'ai',
      platforms: ['web'],
    });
    const versionId = await createVersion(sql, appId, ds);
    const id = await upsertScreen(sql, {
      appId,
      versionId,
      pageUrl: 'https://b.test/',
      viewport: 390,
      theme: 'dark',
      image,
      tags,
      ocrText: '',
      colors: [],
      tasteScore: null,
      textEmbedding: null,
      imageEmbedding: null,
    });
    const [row] =
      await sql`select text_embedding is null as t from public.screens where id = ${id}`;
    expect(row!.t).toBe(true);
  });
});
