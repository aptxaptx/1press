import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../../packages/ui/src/tokens.css', import.meta.url)),
  'utf8',
);

// CLAUDE.md section 43 (design lane): calm white and true-dark canvas, ink primary, light then dark.
const spec: Record<string, [string, string]> = {
  canvas: ['#ffffff', '#121212'],
  surface: ['#ffffff', '#1e1e1e'],
  ink: ['#0d0d0d', '#f2f2f2'],
  muted: ['#6b6b6b', '#a3a3a3'],
  line: ['#ebebeb', '#242424'],
  accent: ['#0d0d0d', '#f2f2f2'],
  'accent-soft': ['#f2f2f2', '#1f1f1f'],
  success: ['#1a7f4e', '#3fbf7f'],
  warning: ['#a8650a', '#e0a84a'],
  danger: ['#c4332b', '#f0665d'],
};

describe('tokens.css matches section 43', () => {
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
  it('one neutral sans for headings and body', () => {
    expect(css).toContain('--font-head: var(--font-sans);');
    expect(css).toContain('--font-body: var(--font-sans);');
  });
});
