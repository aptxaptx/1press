import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { diffSystems, judgeRedesign, recrawlDue, visualDiff } from '../src/recrawl/diff';
import type { DesignSystem } from '../src/types';

const svg = (bg: string, block: string, h = 900) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="${h}"><rect width="100%" height="100%" fill="${bg}"/><rect x="120" y="120" width="800" height="200" fill="${block}"/><rect x="120" y="400" width="400" height="60" fill="${block}"/></svg>`,
    ),
  )
    .png()
    .toBuffer();

const ds = (over: Partial<DesignSystem> = {}): DesignSystem => ({
  palette: [
    { hex: '#ffffff', role: 'background', share: 0.7 },
    { hex: '#111111', role: 'text', share: 0.2 },
    { hex: '#5b45e0', role: 'accent', share: 0.05 },
  ],
  fonts: [{ family: 'Inter', role: 'body', share: 1 }],
  typeScale: [
    { size: 14, count: 10 },
    { size: 16, count: 40 },
    { size: 20, count: 5 },
    { size: 48, count: 2 },
  ],
  weights: [400, 600],
  spacing: { base: 4, values: [4, 8, 16] },
  radius: [8],
  shadows: [],
  components: [],
  dark: null,
  ...over,
});

describe('visual diff', () => {
  it('is zero for identical images and high for a new look', async () => {
    const a = await svg('#ffffff', '#111111');
    expect(await visualDiff(a, a)).toBe(0);
    const b = await svg('#0b0b10', '#8f7dff');
    expect(await visualDiff(a, b)).toBeGreaterThan(0.6);
  });
  it('stays low for a small copy-sized change', async () => {
    const a = await svg('#ffffff', '#111111');
    const c = await sharp(a)
      .composite([
        {
          input: Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="30"><rect width="200" height="30" fill="#777"/></svg>',
          ),
          top: 600,
          left: 120,
        },
      ])
      .png()
      .toBuffer();
    expect(await visualDiff(a, c)).toBeLessThan(0.05);
  });
  it('counts a large change in page length', async () => {
    const d = await visualDiff(
      await svg('#ffffff', '#111111', 900),
      await svg('#ffffff', '#111111', 2700),
    );
    expect(d).toBeGreaterThan(0.2);
  });
});

describe('redesign judgement', () => {
  it('ignores unchanged systems', () => {
    expect(diffSystems(ds(), ds()).score).toBe(0);
    expect(judgeRedesign('Acme', 0.5, diffSystems(ds(), ds())).redesign).toBe(false);
  });
  it('flags new fonts plus a new accent with a large visual change', () => {
    const after = ds({
      fonts: [
        { family: 'Fraunces', role: 'heading', share: 0.3 },
        { family: 'Inter', role: 'body', share: 0.7 },
      ],
      palette: [
        { hex: '#ffffff', role: 'background', share: 0.7 },
        { hex: '#e0452b', role: 'accent', share: 0.05 },
      ],
    });
    const sys = diffSystems(ds(), after);
    expect(sys.fontsChanged).toEqual(['fraunces']);
    expect(sys.accentChanged).toEqual({ from: '#5b45e0', to: '#e0452b' });
    const v = judgeRedesign('Acme', 0.45, sys);
    expect(v.redesign).toBe(true);
    expect(v.summary).toContain('Acme redesigned');
  });
  it('does not flag a visual change without a system change', () => {
    expect(judgeRedesign('Acme', 0.9, diffSystems(ds(), ds({ radius: [8] }))).redesign).toBe(false);
  });
  it('recrawls top apps weekly and others monthly', () => {
    const now = new Date('2026-12-11T00:00:00Z');
    const d8 = new Date('2026-12-03T00:00:00Z');
    expect(recrawlDue(d8, true, now)).toBe(true);
    expect(recrawlDue(d8, false, now)).toBe(false);
  });
});
