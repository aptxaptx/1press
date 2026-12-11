import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../../packages/ui/src/tokens.css', import.meta.url)),
  'utf8',
);

// CLAUDE.md sections 43 and 43a (design lane): white by default, Fly-style brand layer, light then dark.
const spec: Record<string, [string, string]> = {
  canvas: ['#ffffff', '#140e2a'],
  surface: ['#ffffff', '#1f1740'],
  ink: ['#241a47', '#f3f0ff'],
  muted: ['#625a7c', '#aaa2c8'],
  line: ['#ece8f6', '#2a2150'],
  accent: ['#ff6f57', '#ff7a63'],
  'on-accent': ['#241a47', '#140e2a'],
  'accent-ink': ['#6a35e6', '#b8a0ff'],
  'surface-sunk': ['#f6f3ff', '#1f1740'],
  success: ['#1a7f4e', '#3fbf7f'],
  warning: ['#a8650a', '#e0a84a'],
  danger: ['#c4332b', '#f0665d'],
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

describe('tokens.css matches sections 43 and 43a', () => {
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
  it('radius 10 on controls and 28 on cards and tiles', () => {
    expect(css).toContain('--radius-control: 10px;');
    expect(css).toContain('--radius-card: 28px;');
    expect(css).toContain('--radius-tile: 28px;');
  });
  it('serif display heads, sans body', () => {
    expect(css).toContain('--font-head: var(--font-fraunces)');
    expect(css).toContain('--font-body: var(--font-sans);');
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
