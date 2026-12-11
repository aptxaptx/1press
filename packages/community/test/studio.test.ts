import { describe, expect, it } from 'vitest';
import {
  cleanWhy,
  contrast,
  decodePng,
  extractPalette,
  guessTags,
  imageInfo,
  mockPalette,
  parseTagList,
  slugify,
  submissionErrors,
  tokensFromPalette,
  type StudioDraft,
} from '../src/studio';
import { encodePng, settingsPng } from './png';

describe('imageInfo', () => {
  it('reads PNG, GIF, JPEG and WebP sizes from headers', () => {
    expect(imageInfo(settingsPng())).toEqual({ format: 'png', width: 120, height: 80 });
    const gif = Buffer.from('GIF89a\x40\x01\xf0\x00', 'latin1');
    expect(imageInfo(Buffer.concat([gif, Buffer.alloc(10)]))).toEqual({
      format: 'gif',
      width: 320,
      height: 240,
    });
    // JPEG: SOI, APP0 (len 16), SOF0 with height 480, width 640.
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
      Buffer.alloc(14),
      Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x03]),
      Buffer.alloc(12),
    ]);
    expect(imageInfo(jpeg)).toEqual({ format: 'jpeg', width: 640, height: 480 });
    const webp = Buffer.alloc(30);
    webp.write('RIFF', 0, 'ascii');
    webp.write('WEBP', 8, 'ascii');
    webp.write('VP8X', 12, 'ascii');
    webp.writeUIntLE(1439, 24, 3);
    webp.writeUIntLE(899, 27, 3);
    expect(imageInfo(webp)).toEqual({ format: 'webp', width: 1440, height: 900 });
  });

  it('rejects other files and absurd sizes', () => {
    expect(imageInfo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(imageInfo(Buffer.alloc(0))).toBeNull();
    const huge = settingsPng();
    huge.writeUInt32BE(50_000, 16);
    expect(imageInfo(huge)).toBeNull();
  });
});

describe('decodePng and palette', () => {
  it('decodes every filter type exactly', () => {
    const png = encodePng(7, 10, (x, y) => [
      (x * 37 + y) & 255,
      (y * 23) & 255,
      (x * y * 11) & 255,
    ]);
    const px = decodePng(png)!;
    expect(px.width).toBe(7);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 7; x++) {
        const o = (y * 7 + x) * 4;
        expect([px.data[o], px.data[o + 1], px.data[o + 2], px.data[o + 3]]).toEqual([
          (x * 37 + y) & 255,
          (y * 23) & 255,
          (x * y * 11) & 255,
          255,
        ]);
      }
  });

  it('measures the most common colors and names tokens', () => {
    const palette = extractPalette(decodePng(settingsPng())!);
    expect(palette.map((p) => p.hex)).toEqual(['#ffffff', '#f3f2fa', '#5b45e0', '#1c1b3a']);
    expect(palette.reduce((n, p) => n + p.share, 0)).toBeCloseTo(1, 2);
    const t = tokensFromPalette(palette, false);
    expect(t.colors.ink).toBe('#1c1b3a');
    expect(t.colors.accent).toBe('#5b45e0');
    expect(t.theme).toBe('light');
    expect(t.mock).toBe(false);
  });

  it('gives a deterministic, readable mock palette', () => {
    expect(mockPalette('https://linear.app')).toEqual(mockPalette('https://linear.app'));
    const t = tokensFromPalette(mockPalette('https://linear.app'), true);
    expect(contrast(t.colors.ink!, t.colors.canvas!)).toBeGreaterThan(4.5);
    expect(t.mock).toBe(true);
  });
});

describe('tags and drafts', () => {
  it('guesses screen type and elements from the hint', () => {
    const t = tokensFromPalette(extractPalette(decodePng(settingsPng())!), false);
    expect(guessTags('Calm settings toggle_list.png', t)).toMatchObject({
      screenType: 'settings',
      uiElements: ['toggle'],
      styles: ['light', 'minimal'],
    });
    expect(guessTags('screenshot', t).screenType).toBeNull();
  });

  it('slugs and tag lists', () => {
    expect(slugify('Calm Settings, à la Linear!')).toBe('calm-settings-a-la-linear');
    expect(slugify('***')).toBe('pattern');
    expect(parseTagList('Toggle, side bar,toggle,, Tabs ')).toEqual(['toggle', 'side-bar', 'tabs']);
  });

  it('blocks submission until the draft is complete', () => {
    const base: StudioDraft = {
      title: 'Calm settings',
      screenType: 'settings',
      why: [1, 2, 3].map((i) => ({ title: `Point ${i}`, body: 'Because it helps.' })),
      prompt: 'Build a settings page with grouped toggles and one primary action.',
      colors: { canvas: '#f3f2fa' },
    };
    expect(submissionErrors(base)).toEqual([]);
    expect(submissionErrors({ ...base, why: base.why.slice(0, 2) })).toContain(
      'Write 3 to 5 why points.',
    );
    expect(submissionErrors({ ...base, screenType: null })).toContain('Choose a screen type.');
    expect(submissionErrors({ ...base, prompt: 'short' })).toContain(
      'Write a prompt of at least 40 characters.',
    );
    expect(submissionErrors({ ...base, colors: { canvas: 'red' } })).toHaveLength(1);
    expect(
      cleanWhy([
        { title: ' A ', body: ' b ', principle: 'Visual Hierarchy' },
        { title: '', body: '' },
      ]),
    ).toEqual([{ title: 'A', body: 'b', principle: 'visual-hierarchy' }]);
  });
});
