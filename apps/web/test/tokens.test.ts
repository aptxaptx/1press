import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../../packages/ui/src/tokens.css', import.meta.url)),
  'utf8',
);

// CLAUDE.md section 30: every token, light then dark.
const spec: Record<string, [string, string]> = {
  canvas: ['#f3f2fa', '#14132a'],
  surface: ['#ffffff', '#1d1c38'],
  ink: ['#1c1b3a', '#eeedf9'],
  muted: ['#5d5b7a', '#a9a7c4'],
  line: ['#e3e1f0', '#2c2a4a'],
  accent: ['#5b45e0', '#8f7dff'],
  'accent-soft': ['#ebe7ff', '#2b2560'],
  success: ['#1f8a5b', '#3fc28a'],
  warning: ['#b7791f', '#e0a84a'],
  danger: ['#c2413a', '#ef6b62'],
};

describe('tokens.css matches section 30', () => {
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
  it('radius 10 on controls and 16 on cards', () => {
    expect(css).toContain('--radius-control: 10px;');
    expect(css).toContain('--radius-card: 16px;');
  });
});
