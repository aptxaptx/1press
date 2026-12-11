import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  creditLine,
  EXPORT_FORMATS,
  exportSystem,
  hexToHslTriplet,
  isExportFormat,
  systemUrl,
  type ExportFormat,
} from '../src/exports';
import { sampleSystem, type DesignSystem } from '../src/systems';

/** A creator's fork, so credit, fork credit and ramps all show up in snapshots. */
function forkedSystem(): DesignSystem {
  const s = sampleSystem({
    slug: 'quiet-violet',
    name: 'Quiet Violet',
    version: 3,
    credit: {
      creator: { name: 'Ada Lovelace', handle: 'ada', url: 'https://ada.dev' },
      forkedFrom: { slug: '1press', name: '1press', creatorName: '1press' },
    },
  });
  s.tokens.color.ramps = {
    light: { violet: { '100': '#ebe7ff', '500': '#5b45e0', '900': '#2b2560' } },
    dark: { violet: { '100': '#2b2560', '500': '#8f7dff', '900': '#ebe7ff' } },
  };
  return s;
}

/**
 * Minimal CSS check: comments stripped, braces balance, and every block that holds declarations
 * holds only `--name: value;` custom properties.
 */
function checkCss(css: string): string[] {
  const problems: string[] = [];
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  for (const ch of body) {
    if (ch === '{') depth++;
    if (ch === '}') depth--;
    if (depth < 0) problems.push('closing brace without opening brace');
  }
  if (depth !== 0) problems.push(`unbalanced braces (${depth})`);
  for (const m of body.matchAll(/\{([^{}]*)\}/g)) {
    const inner = (m[1] ?? '').trim();
    if (!inner) continue;
    if (!inner.endsWith(';')) problems.push(`block does not end with ;: ${inner.slice(-40)}`);
    for (const decl of inner.split(';')) {
      const d = decl.trim();
      if (d && !/^--[a-z0-9-]+:\s*[^;{}]+$/.test(d)) problems.push(`bad declaration: ${d}`);
    }
  }
  return problems;
}

/** Pull the object literal out of `<prefix> {...}<suffix>` and parse it as JSON. */
function objectAfter(body: string, prefix: string, suffix: string): unknown {
  const start = body.indexOf(prefix);
  const end = body.lastIndexOf(suffix);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return JSON.parse(body.slice(start + prefix.length, end));
}

const FORMATS = EXPORT_FORMATS.map((f) => f.id);

describe('exports', () => {
  it('lists every format in section 14', () => {
    expect(FORMATS).toEqual([
      'css',
      'dtcg',
      'tailwind',
      'shadcn',
      'react-native',
      'figma',
      'claude-md',
      'cursorrules',
    ]);
    expect(isExportFormat('css')).toBe(true);
    expect(isExportFormat('sass')).toBe(false);
  });

  it('writes a credit line with the system link, the creator and the original', () => {
    expect(creditLine(sampleSystem())).toBe(
      '1press design system v1 from 1press: https://1press.com/s/1press. Made by 1press (https://1press.com).',
    );
    expect(creditLine(forkedSystem())).toBe(
      'Quiet Violet design system v3 from 1press: https://1press.com/s/quiet-violet. Made by Ada Lovelace (https://ada.dev). Forked from 1press by 1press: https://1press.com/s/1press.',
    );
    const inspired = sampleSystem({
      slug: 'linear-inspired',
      name: 'Linear inspired',
      credit: { inspiredBy: { name: 'Linear', url: 'https://linear.app' } },
    });
    expect(creditLine(inspired)).toContain(
      'In the spirit of Linear (https://linear.app), not affiliated.',
    );
  });

  it('refuses to export an invalid system', () => {
    const bad = sampleSystem({ slug: 'Not A Slug' });
    expect(() => exportSystem(bad, 'css')).toThrow(/System is not valid: slug/);
  });

  for (const format of FORMATS) {
    describe(format, () => {
      const s = forkedSystem();
      const file = exportSystem(s, format as ExportFormat);

      it('carries the credit line and links back to 1press', () => {
        expect(file.body).toContain(creditLine(s));
        expect(file.body).toContain(systemUrl('quiet-violet'));
        expect(file.body).toContain(systemUrl('1press'));
        expect(file.body).toContain('Ada Lovelace');
        expect(file.body.endsWith('\n')).toBe(true);
      });

      it('matches its snapshot', () => {
        expect({ filename: file.filename, mime: file.mime }).toMatchSnapshot();
        expect(file.body).toMatchSnapshot();
      });
    });
  }

  it('CSS variables parse and cover every token group', () => {
    const { body } = exportSystem(forkedSystem(), 'css');
    expect(checkCss(body)).toEqual([]);
    for (const v of [
      '--color-canvas: #ffffff;',
      '--color-canvas: #000000;',
      '--color-violet-500: #5b45e0;',
      '--font-heading: "-apple-system", "BlinkMacSystemFont", "SF Pro Display", system-ui, sans-serif;',
      '--text-display-size: 56px;',
      '--space-4: 16px;',
      '--radius-pill: 9999px;',
      '--shadow-float: 0 1px 2px',
      '--duration-fast: 150ms;',
      '--ease-out: cubic-bezier(0, 0, 0.58, 1);',
    ])
      expect(body).toContain(v);
  });

  it('shadcn theme parses and uses HSL triplets', () => {
    const { body } = exportSystem(forkedSystem(), 'shadcn');
    expect(checkCss(body)).toEqual([]);
    expect(body).toMatch(/--background: [\d.]+ [\d.]+% [\d.]+%;/);
    expect(body).toContain('--radius: 0.625rem;');
    expect(body).toContain('.dark {');
    expect(hexToHslTriplet('#ffffff')).toBe('0 0% 100%');
    expect(hexToHslTriplet('#5b45e0')).toBe('248.5 71.4% 57.5%');
    expect(hexToHslTriplet('#f00')).toBe('0 100% 50%');
  });

  it('shadcn primary text is readable on the accent', () => {
    const { body } = exportSystem(sampleSystem(), 'shadcn');
    // light accent #0071e3 takes white text
    expect(body).toContain('--primary-foreground: 0 0% 100%;');
    expect(contrastRatio('#0071e3', '#ffffff')).toBeGreaterThan(4.5);
  });

  it('CSS checker catches broken output', () => {
    expect(checkCss(':root { --a: 1px; color: red; }')).toEqual(['bad declaration: color: red']);
    expect(checkCss(':root { --a: 1px;')).toEqual(['unbalanced braces (1)']);
  });

  it('W3C tokens are valid JSON with $value and $type', () => {
    const doc = JSON.parse(exportSystem(forkedSystem(), 'dtcg').body);
    expect(doc.$description).toBe(creditLine(forkedSystem()));
    expect(doc.$extensions['com.1press'].forkedFrom).toBe('https://1press.com/s/1press');
    expect(doc.color.light.$type).toBe('color');
    expect(doc.color.light.accent).toEqual({ $value: '#0071e3' });
    expect(doc.color.dark.violet['500']).toEqual({ $value: '#8f7dff' });
    expect(doc.font.family.heading.$value[0]).toBe('-apple-system');
    expect(doc.typography.title.$value.fontFamily).toBe('{font.family.heading}');
    expect(doc.spacing['4']).toEqual({ $value: '16px' });
    expect(doc.shadow.float.$value).toHaveLength(2);
    expect(doc.motion.easing.out.$value).toEqual([0, 0, 0.58, 1]);
    // every leaf token sits under a group with $type or carries its own
    const leaves: string[] = [];
    const walk = (node: Record<string, unknown>, path: string, typed: boolean) => {
      const hasType = typed || typeof node.$type === 'string';
      if ('$value' in node) {
        if (!hasType) leaves.push(path);
        return;
      }
      for (const [k, v] of Object.entries(node))
        if (!k.startsWith('$') && v && typeof v === 'object')
          walk(v as Record<string, unknown>, `${path}.${k}`, hasType);
    };
    walk(doc, '', false);
    expect(leaves).toEqual([]);
  });

  it('Figma tokens are valid Tokens Studio JSON', () => {
    const doc = JSON.parse(exportSystem(forkedSystem(), 'figma').body);
    expect(doc.$metadata.tokenSetOrder).toEqual(['global', 'light', 'dark']);
    expect(doc.$metadata.credit).toBe(creditLine(forkedSystem()));
    expect(doc.light.color.accent).toEqual({ value: '#0071e3', type: 'color' });
    expect(doc.global.boxShadow.float.value[0]).toMatchObject({
      x: '0',
      y: '1',
      blur: '2',
      type: 'dropShadow',
    });
    expect(doc.global.typography.title.value.fontFamily).toBe('{fontFamilies.heading}');
  });

  it('Tailwind config is an object literal', () => {
    const { body } = exportSystem(forkedSystem(), 'tailwind');
    expect(body).not.toContain('module.exports');
    const config = objectAfter(body, 'export default ', ';') as {
      darkMode: string;
      theme: { extend: Record<string, Record<string, unknown>> };
    };
    expect(config.darkMode).toBe('class');
    expect(config.theme.extend.colors!.canvas).toEqual({ DEFAULT: '#ffffff', dark: '#000000' });
    expect(config.theme.extend.fontSize!.body).toEqual([
      '1rem',
      { lineHeight: '1.6', fontWeight: '400' },
    ]);
    expect(config.theme.extend.borderRadius!.card).toBe('18px');
  });

  it('React Native theme is a typed object with numeric sizes', () => {
    const { body } = exportSystem(forkedSystem(), 'react-native');
    const theme = objectAfter(body, 'export const theme = ', ' as const;') as {
      colors: { light: Record<string, string> };
      text: Record<string, { fontFamily: string; fontSize: number; lineHeight: number }>;
      shadow: Record<string, { shadowColor: string; shadowOpacity: number; shadowRadius: number }>;
      spacing: Record<string, number>;
    };
    expect(theme.colors.light.accentSoft).toBe('#e8f2ff');
    expect(theme.text.title).toMatchObject({
      fontFamily: '-apple-system',
      fontSize: 28,
      lineHeight: 31,
    });
    expect(theme.shadow.float).toMatchObject({
      shadowColor: '#000000',
      shadowOpacity: 0.08,
      shadowRadius: 12,
    });
    expect(theme.spacing['4']).toBe(16);
    expect(body).toContain('export type Theme = typeof theme;');
  });

  it('CLAUDE.md and .cursorrules carry the prompt, rules and components', () => {
    const s = forkedSystem();
    for (const f of ['claude-md', 'cursorrules'] as const) {
      const { body } = exportSystem(s, f);
      expect(body).toContain(s.prompt);
      expect(body).toContain('- One primary action per screen.');
      expect(body).toContain('- Button: ');
      expect(body).toContain('| accent | #0071e3 | #2997ff |');
    }
    expect(exportSystem(s, 'claude-md').body.startsWith('# Design system: Quiet Violet\n')).toBe(
      true,
    );
  });
});
