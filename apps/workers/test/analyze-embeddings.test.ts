/**
 * Real model checks: downloads MiniLM and CLIP into <repo>/.cache/models on first run.
 * Set ONEPRESS_SKIP_MODELS=1 to skip on machines without network access.
 */
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  embedImage,
  embedText,
  IMAGE_DIMS,
  TEXT_DIMS,
  toPgVector,
  EmbeddingUnavailableError,
} from '../src/analyze/embeddings';

const norm = (v: number[]): number => Math.hypot(...v);
const dot = (a: number[], b: number[]): number => a.reduce((s, x, i) => s + x * (b[i] ?? 0), 0);

describe('toPgVector', () => {
  it('formats a pgvector literal', () => {
    expect(toPgVector([0.1, -0.25, 1])).toBe('[0.1,-0.25,1]');
    expect(toPgVector([Number.NaN])).toBe('[0]');
  });
  it('has a typed unavailable error', () => {
    const e = new EmbeddingUnavailableError('m', new Error('offline'));
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('EmbeddingUnavailableError');
    expect(e.message).toContain('offline');
  });
});

describe.skipIf(process.env.ONEPRESS_SKIP_MODELS === '1')('local embedding models', () => {
  it('embeds text as 384-dim unit vectors with sensible similarity', async () => {
    const [a, b, c] = await embedText([
      'dark pricing page with yearly toggle',
      'pricing plans with monthly and annual billing switch',
      'a recipe for banana bread',
    ]);
    for (const v of [a, b, c]) {
      expect(v).toHaveLength(TEXT_DIMS);
      expect(norm(v as number[])).toBeCloseTo(1, 4);
    }
    expect(dot(a as number[], b as number[])).toBeGreaterThan(dot(a as number[], c as number[]));
    expect(await embedText([])).toEqual([]);
  }, 600_000);

  it('embeds an image as a 512-dim unit vector', async () => {
    const png = await sharp({
      create: { width: 320, height: 200, channels: 3, background: '#5b45e0' },
    })
      .png()
      .toBuffer();
    const webp = await sharp({
      create: {
        width: 320,
        height: 200,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .webp()
      .toBuffer();
    const a = await embedImage(png);
    const b = await embedImage(webp);
    expect(a).toHaveLength(IMAGE_DIMS);
    expect(b).toHaveLength(IMAGE_DIMS);
    expect(norm(a)).toBeCloseTo(1, 4);
    expect(norm(b)).toBeCloseTo(1, 4);
    expect(dot(a, a)).toBeGreaterThan(dot(a, b));
  }, 600_000);
});
