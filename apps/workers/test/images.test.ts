import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { blurDataUrl, captureHash, screenKeyBase, storeImage } from '../src/capture/images';
import { assertKey, createLocalStorage, type Storage } from '../src/storage';

let dir: string;
let store: Storage;

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 91, g: 69, b: 224 } } })
    .png()
    .toBuffer();

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), '1press-images-'));
  store = createLocalStorage(dir, '/media');
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('local storage', () => {
  it('puts, gets and reports existence', async () => {
    const url = await store.put('a/b.txt', Buffer.from('hi'), 'text/plain');
    expect(url).toBe('/media/a/b.txt');
    expect(await store.exists('a/b.txt')).toBe(true);
    expect((await store.get('a/b.txt'))?.toString()).toBe('hi');
    expect(await store.exists('a/missing.txt')).toBe(false);
    expect(await store.get('a/missing.txt')).toBeNull();
  });

  it('rejects unsafe keys', () => {
    for (const k of ['', '/abs', '../up', 'a/../b', 'a//b', 'a\\b'])
      expect(() => assertKey(k)).toThrow();
  });
});

describe('keys', () => {
  it('builds deterministic screen keys', () => {
    const h = captureHash('https://linear.app/pricing', '2026-12-11T10:00:00Z');
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(captureHash('https://linear.app/pricing', '2026-12-11T23:00:00Z')).toBe(h);
    expect(captureHash('https://linear.app/pricing', '2026-12-12T00:00:00Z')).not.toBe(h);
    expect(screenKeyBase('Linear App', h, 1440, 'dark', 'full')).toBe(
      `screens/linear-app/${h}/1440-dark-full`,
    );
  });
});

describe('storeImage', () => {
  it('writes WebP original and thumbnails at fixed widths', async () => {
    const img = await storeImage(await png(1440, 3000), 'screens/t/x/1440-light-full', store);
    expect(img.key).toBe('screens/t/x/1440-light-full.webp');
    expect(img.url).toBe('/media/screens/t/x/1440-light-full.webp');
    expect([img.width, img.height]).toEqual([1440, 3000]);
    expect(img.bytes).toBeGreaterThan(0);
    for (const w of [320, 640, 1280]) {
      expect(img.thumbs[w]).toBe(`/media/screens/t/x/1440-light-full-${w}.webp`);
      const meta = await sharp(
        (await store.get(`screens/t/x/1440-light-full-${w}.webp`)) as Buffer,
      ).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(w);
    }
    const orig = await sharp((await store.get(img.key)) as Buffer).metadata();
    expect(orig.format).toBe('webp');
  });

  it('never upscales: widths at or above the source point to the original', async () => {
    const img = await storeImage(await png(390, 844), 'screens/t/x/390-light-view', store);
    expect(img.thumbs[320]).toBe('/media/screens/t/x/390-light-view-320.webp');
    expect(img.thumbs[640]).toBe(img.url);
    expect(img.thumbs[1280]).toBe(img.url);
    expect(await store.exists('screens/t/x/390-light-view-640.webp')).toBe(false);
  });

  it('makes a 16px blurred WebP data URL', async () => {
    const url = await blurDataUrl(await png(800, 600));
    expect(url.startsWith('data:image/webp;base64,')).toBe(true);
    const meta = await sharp(Buffer.from(url.split(',')[1] ?? '', 'base64')).metadata();
    expect(meta.width).toBe(16);
    expect(meta.height).toBe(12);
  });
});
