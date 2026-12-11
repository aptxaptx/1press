import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../../packages/ui/src/tokens.css', import.meta.url)),
  'utf8',
);

// CLAUDE.md section 30 / 43b (Apple minimalism): white by default, light then dark.
const spec: Record<string, [string, string]> = {
  canvas: ['#ffffff', '#000000'],
  surface: ['#ffffff', '#1d1d1f'],
  ink: ['#1d1d1f', '#f5f5f7'],
  muted: ['#6e6e73', '#a1a1a6'],
  line: ['#d2d2d7', '#424245'],
  accent: ['#0071e3', '#2997ff'],
  'on-accent': ['#ffffff', '#1d1d1f'],
  'accent-ink': ['#0066cc', '#2997ff'],
  'surface-sunk': ['#f5f5f7', '#1d1d1f'],
  success: ['#1a7f4e', '#3fc28a'],
  warning: ['#a8650a', '#e0a84a'],
  danger: ['#c4332b', '#ef6b62'],
};

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('tokens.css matches section 30 (43b)', () => {
  const [light, ...darkBlocks] = css.split(
    /@media \(prefers-color-scheme: dark\)|:root\[data-theme='dark'\]/,
  );
  for (const [name, [l, d]] of Object.entries(spec)) {
    it(`--${name}`, () => {
      expect(light).toContain(`--${name}: ${l};`);
      for (const block of darkBlocks) expect(block).toContain(`--${name}: ${d};`);
    });
  }
  it('type scale is 14, 16, 20, 28, 40, 56', () => {
    [14, 16, 20, 28, 40, 56].forEach((px, i) => expect(css).toContain(`--text-${i + 1}: ${px}px;`));
  });
  it('radius 10 on controls and 18 on cards and tiles', () => {
    expect(css).toContain('--radius-control: 10px;');
    expect(css).toContain('--radius-card: 18px;');
    expect(css).toContain('--radius-tile: 18px;');
  });
  it('system SF stack for sans and display heads', () => {
    expect(css).toContain('-apple-system, BlinkMacSystemFont');
    expect(css).toContain('--font-head: var(--font-sans);');
    expect(css).not.toContain('Fraunces');
  });
  it('nav height 48px', () => {
    expect(css).toContain('--nav-height: 48px;');
  });
  it('text pairs keep 4.5:1 in both themes', () => {
    for (const t of [0, 1] as const) {
      const v = (n: string) => spec[n]![t];
      expect(contrast(v('on-accent'), v('accent'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v('ink'), v('canvas'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v('muted'), v('surface-sunk'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v('accent-ink'), v('canvas'))).toBeGreaterThanOrEqual(4.5);
    }
  });
});