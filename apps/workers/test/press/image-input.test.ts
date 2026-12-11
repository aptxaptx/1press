import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  analyzeImage,
  analyzePixels,
  checkUploadBytes,
  detectImageType,
  normalizeOutline,
  scorePixels,
  UploadError,
  validateUpload,
} from '../../src/press/image-input';

const solid = (
  w: number,
  h: number,
  fmt: 'png' | 'jpeg' | 'webp',
  color = { r: 250, g: 250, b: 250 },
) => {
  const img = sharp({ create: { width: w, height: h, channels: 3, background: color } });
  return img[fmt]().toBuffer();
};

/** A tiny "screenshot": white page, dark heading bar, three loud accents. */
export async function fixtureScreenshot(): Promise<Buffer> {
  const block = (color: string, w: number, h: number) =>
    sharp({ create: { width: w, height: h, channels: 3, background: color } })
      .png()
      .toBuffer();
  return sharp({ create: { width: 800, height: 600, channels: 3, background: '#ffffff' } })
    .composite([
      { input: await block('#222222', 500, 40), left: 60, top: 80 },
      { input: await block('#cccccc', 600, 12), left: 60, top: 150 },
      { input: await block('#ff3366', 160, 48), left: 60, top: 220 },
      { input: await block('#2cb67d', 160, 48), left: 260, top: 220 },
      { input: await block('#3366ff', 160, 48), left: 460, top: 220 },
    ])
    .png()
    .toBuffer();
}

const reason = async (p: Promise<unknown> | (() => unknown)) => {
  try {
    await (typeof p === 'function' ? p() : p);
    return 'ok';
  } catch (err) {
    return err instanceof UploadError ? err.reason : `other:${String(err)}`;
  }
};

describe('upload validation', () => {
  it('detects png, jpeg and webp by magic bytes, not by name', async () => {
    expect(detectImageType(await solid(80, 80, 'png'))).toBe('png');
    expect(detectImageType(await solid(80, 80, 'jpeg'))).toBe('jpeg');
    expect(detectImageType(await solid(80, 80, 'webp'))).toBe('webp');
    expect(detectImageType(Buffer.from('GIF89a......'))).toBeNull();
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectImageType(Buffer.from('%PDF-1.7'))).toBeNull();
  });

  it('rejects other types and files over 8 MB', async () => {
    expect(await reason(() => checkUploadBytes(Buffer.from('GIF89a......')))).toBe('type');
    const big = Buffer.alloc(8 * 1024 * 1024 + 1);
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(await reason(() => checkUploadBytes(big))).toBe('size');
  });

  it('checks dimensions and readability', async () => {
    expect(await validateUpload(await solid(1200, 800, 'png'))).toEqual({
      type: 'png',
      width: 1200,
      height: 800,
    });
    expect(await reason(validateUpload(await solid(8001, 100, 'png')))).toBe('dimensions');
    expect(await reason(validateUpload(await solid(40, 40, 'png')))).toBe('dimensions');
    const broken = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64),
    ]);
    expect(await reason(validateUpload(broken))).toBe('corrupt');
  });
});

describe('pixel analysis (no model key)', () => {
  it('reads palette, theme and accents, and marks too many accents', async () => {
    const a = await analyzePixels(await fixtureScreenshot());
    expect(a.theme).toBe('light');
    expect(a.canvas).toBe('#ffffff');
    expect(a.accents.length).toBe(3);
    const r = scorePixels(a);
    expect(r.marks.map((m) => m.rule)).toContain('color-count');
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(100);
  });

  it('returns the same shape as a URL press, with honest placeholder content', async () => {
    const res = await analyzeImage(await fixtureScreenshot(), { live: false });
    expect(res.mode).toBe('rules');
    expect(res.outline.sections[0]!.body[0]).toMatch(/Placeholder copy/);
    expect(typeof res.result.score).toBe('number');
    expect(res.features.darkness).toBeLessThan(0.2);
  });

  it('normalizes model outlines to safe text', () => {
    const o = normalizeOutline({
      name: 'Acme https://x.png',
      sections: [
        {
          kind: 'weird',
          heading: '🚀 Hi',
          items: [{ title: 'A', body: 'b', meta: '$5' }],
          actions: [{ label: 'Go', primary: true }],
        },
      ],
    });
    expect(o.name).toBe('Acme');
    expect(o.sections[0]).toEqual({
      kind: 'content',
      heading: 'Hi',
      body: [],
      items: [{ title: 'A', body: 'b', meta: '$5' }],
      actions: [{ label: 'Go', primary: true }],
    });
  });
});
