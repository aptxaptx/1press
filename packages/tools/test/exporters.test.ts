import { describe, expect, it } from 'vitest';
import {
  EXPORT_FORMATS,
  SHADCN_VARIABLES,
  exportAll,
  exportSystem,
  isExportFormat,
  slugifyName,
  type ExportFormatId,
} from '../src/exporters';
import { DEFAULT_SYSTEM } from '../src/system';
import type { ToolTokens } from '../src/types';

const tokens: ToolTokens = {
  name: 'Acme',
  icons: { set: 'lucide', size: 20, stroke: 1.5, icons: ['search'] },
};
const ACCENT = '#5b45e0';
const ids = EXPORT_FORMATS.map((f) => f.id);

function balanced(s: string): boolean {
  let depth = 0;
  for (const ch of s) {
    if (ch === '{') depth++;
    if (ch === '}') depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Every object without $value must be a group whose non-$ children are objects. */
function assertLeaves(node: unknown, path = ''): number {
  expect(
    typeof node === 'object' && node !== null && !Array.isArray(node),
    `group at ${path}`,
  ).toBe(true);
  const obj = node as Record<string, unknown>;
  if ('$value' in obj) return 1;
  let count = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('$')) continue;
    count += assertLeaves(v, `${path}.${k}`);
  }
  return count;
}

function evalTailwind(src: string): Record<string, unknown> {
  const body = src.replace('module.exports =', 'return');
  return new Function(body)() as Record<string, unknown>;
}

describe('EXPORT_FORMATS', () => {
  it('lists the eight formats with unique ids and filenames', () => {
    expect(ids).toEqual([
      'css',
      'w3c',
      'tailwind',
      'shadcn',
      'react-native',
      'figma',
      'claude-md',
      'cursorrules',
    ]);
    expect(new Set(EXPORT_FORMATS.map((f) => f.filename)).size).toBe(8);
    expect(isExportFormat('css')).toBe(true);
    expect(isExportFormat('toString')).toBe(false);
  });
});

describe('every format', () => {
  const all = exportAll(tokens, {
    creditName: 'Ada Lovelace',
    creditUrl: 'https://1press.com/s/acme',
  });

  it.each(ids)('%s carries the credit line and the accent hex', (id) => {
    const out = all[id];
    expect(out).toContain('pulled from 1press: https://1press.com/s/acme');
    expect(out).toContain('Ada Lovelace');
    expect(out).toContain(ACCENT);
    expect(out).toBe(out.toString());
    // Hex values are lowercase.
    expect(out).not.toMatch(/#[0-9a-f]*[A-F][0-9a-fA-F]*\b/);
  });

  it('exportAll matches exportSystem per format', () => {
    for (const id of ids) {
      expect(all[id]).toBe(
        exportSystem(tokens, id, {
          creditName: 'Ada Lovelace',
          creditUrl: 'https://1press.com/s/acme',
        }),
      );
    }
  });

  it('is deterministic', () => {
    expect(exportAll(tokens)).toEqual(exportAll(tokens));
    expect(exportAll(JSON.parse(JSON.stringify(tokens)) as ToolTokens)).toEqual(exportAll(tokens));
  });

  it('defaults the credit url to 1press.com', () => {
    for (const out of Object.values(exportAll({}))) expect(out).toContain('https://1press.com');
  });

  it('throws on an unknown format', () => {
    expect(() => exportSystem(tokens, 'nope' as ExportFormatId)).toThrow();
  });
});

describe('css', () => {
  const out = exportSystem(tokens, 'css');
  it('parses: balanced braces, every var used is declared', () => {
    const body = stripComments(out);
    expect(balanced(body)).toBe(true);
    const declared = new Set([...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    const used = [...body.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const u of used) expect(declared.has(u)).toBe(true);
    for (const line of body.split('\n')) {
      if (line.includes('--')) expect(line.trim().endsWith(';')).toBe(true);
    }
  });

  it('has light and dark, including prefers-color-scheme', () => {
    expect(out).toContain(':root {');
    expect(out).toContain('[data-theme="dark"] {');
    expect(out).toContain('@media (prefers-color-scheme: dark)');
    expect(out).toContain('--color-canvas: #f3f2fa;');
    expect(out).toContain('--color-canvas: #14132a;');
    expect(out).toContain('--font-head: "Fraunces", serif;');
    expect(out).toContain('--font-body: "Bricolage Grotesque", sans-serif;');
    expect(out).toContain('--radius-pill: 999px;');
    expect(out).toContain('--icon-size: 20px;');
  });
});

describe('json formats', () => {
  it('w3c is valid JSON with $value on every leaf and credit metadata', () => {
    const doc = JSON.parse(exportSystem(tokens, 'w3c')) as Record<string, unknown>;
    expect(assertLeaves(doc)).toBeGreaterThan(50);
    expect(String(doc.$description)).toContain('1press');
    const ext = (doc.$extensions as Record<string, Record<string, unknown>>)['com.1press'];
    expect(ext?.url).toBe('https://1press.com');
    const color = doc.color as Record<string, Record<string, { $type: string; $value: string }>>;
    expect(color.light?.accent).toEqual({ $type: 'color', $value: ACCENT });
    const shadow = (doc.shadow as Record<string, { $type: string; $value: unknown[] }>).float;
    expect(shadow?.$type).toBe('shadow');
    expect(Array.isArray(shadow?.$value)).toBe(true);
    const easing = (doc.easing as Record<string, { $type: string; $value: number[] }>).out;
    expect(easing).toEqual({ $type: 'cubicBezier', $value: [0.2, 0.8, 0.2, 1] });
  });

  it('figma is valid JSON with global, light and dark sets', () => {
    const doc = JSON.parse(exportSystem(tokens, 'figma')) as Record<string, unknown>;
    for (const set of ['global', 'light', 'dark']) assertLeaves(doc[set], set);
    expect((doc.$metadata as { tokenSetOrder: string[] }).tokenSetOrder).toEqual([
      'global',
      'light',
      'dark',
    ]);
    const dark = doc.dark as { color: Record<string, { $value: string }> };
    expect(dark.color.accent?.$value).toBe('#8f7dff');
  });

  it('falls back to a plain value for an unparseable shadow', () => {
    const t: ToolTokens = { space: { ...DEFAULT_SYSTEM.space, shadow: { odd: 'var(--x) 0 0' } } };
    const doc = JSON.parse(exportSystem(t, 'w3c')) as {
      shadow: Record<string, { $value: string; $type?: string }>;
    };
    expect(doc.shadow.odd?.$type).toBeUndefined();
    expect(typeof doc.shadow.odd?.$value).toBe('string');
  });
});

describe('tailwind', () => {
  it('is valid JS exporting a theme.extend object', () => {
    const cfg = evalTailwind(exportSystem(tokens, 'tailwind')) as {
      theme: {
        extend: {
          colors: Record<string, unknown>;
          fontSize: Record<string, unknown>;
          spacing: Record<string, string>;
        };
      };
    };
    expect((cfg.theme.extend.colors.accent as { DEFAULT: string }).DEFAULT).toBe(ACCENT);
    expect(cfg.theme.extend.fontSize['text-6']).toEqual(['56px', { lineHeight: '1.1' }]);
    expect(cfg.theme.extend.spacing['space-4']).toBe('16px');
  });
});

describe('shadcn', () => {
  const out = exportSystem(tokens, 'shadcn');
  it('has :root and .dark with every variable as an HSL triplet', () => {
    const root = /:root \{([\s\S]*?)\}/.exec(out)?.[1] ?? '';
    const dark = /\.dark \{([\s\S]*?)\}/.exec(out)?.[1] ?? '';
    for (const block of [root, dark]) {
      for (const v of SHADCN_VARIABLES) {
        expect(block).toMatch(
          new RegExp(`--${v}: \\d+(\\.\\d+)? \\d+(\\.\\d+)?% \\d+(\\.\\d+)?%;`),
        );
      }
    }
    expect(root).toContain('--radius: 10px;');
    expect(balanced(stripComments(out))).toBe(true);
  });
});

describe('react-native', () => {
  it('exports a typed theme object', () => {
    const out = exportSystem(tokens, 'react-native');
    expect(out).toContain('export const theme = ');
    expect(out).toContain('as const;');
    expect(out).toContain('export type Theme = typeof theme;');
    const obj = JSON.parse(
      /export const theme = ([\s\S]*?) as const;/.exec(out)?.[1] ?? 'null',
    ) as {
      typeScale: Record<string, { fontSize: number; lineHeight: number }>;
      shadows: Record<string, { shadowColor: string }>;
    };
    expect(obj.typeScale['text-2']).toEqual({ fontSize: 16, lineHeight: 26 });
    expect(obj.shadows.float?.shadowColor).toBe('#1c1b3a');
  });
});

describe('markdown and text', () => {
  it('claude-md holds tokens, rules and the master prompt', () => {
    const out = exportSystem(tokens, 'claude-md');
    expect(out).toContain('## Design system: Acme');
    expect(out).toContain('| accent | #5b45e0 | #8f7dff |');
    expect(out).toContain('### Master prompt');
    expect(out).toContain('One primary action per screen');
  });

  it('cursorrules is plain text with the prompt', () => {
    const out = exportSystem(tokens, 'cursorrules');
    expect(out.startsWith('# Acme design system')).toBe(true);
    expect(out).toContain('No emoji icons');
  });
});

describe('escaping', () => {
  const hostile = 'Evil */ } body { color: red } /* "quote\' `tick`\n# Heading';
  const all = exportAll(
    {
      name: hostile,
      type: {
        ...DEFAULT_SYSTEM.type,
        headFamily: 'Bad"; } * { x: y',
        bodyFamily: 'A, "B C", sans-serif',
      },
      space: { ...DEFAULT_SYSTEM.space, shadow: { float: '0 0 1px red; } html { display: none' } },
    },
    { creditName: 'Mallory */ x' },
  );

  it('cannot break out of CSS comments or rules', () => {
    for (const id of ['css', 'shadcn'] as const) {
      const out = all[id];
      const body = stripComments(out);
      expect(balanced(body)).toBe(true);
      expect(body).not.toContain('body {');
      expect(body).not.toContain('html {');
      expect(body).not.toContain('Evil');
    }
    expect(all.css).toContain('--font-body: "A", "B C", sans-serif;');
  });

  it('keeps JSON and JS valid', () => {
    const w3c = JSON.parse(all.w3c) as { $extensions: Record<string, { name: string }> };
    expect(w3c.$extensions['com.1press']?.name).toContain('Evil */');
    JSON.parse(all.figma);
    expect(() => evalTailwind(all.tailwind)).not.toThrow();
    const rn = /export const theme = ([\s\S]*?) as const;/.exec(all['react-native'])?.[1] ?? '';
    expect((JSON.parse(rn) as { name: string }).name).toContain('"quote');
    // The line comment stays one line.
    expect(all['react-native'].split('\n')[1]).toBe('export const theme = {');
  });

  it('keeps markdown headings on one line', () => {
    expect(all['claude-md'].split('\n')[0]).not.toContain('\n');
    expect(all['claude-md']).not.toMatch(/^# Heading/m);
    expect(all.cursorrules).not.toMatch(/^# Heading/m);
  });
});

describe('slugifyName', () => {
  it('makes lowercase ascii slugs', () => {
    expect(slugifyName('Linear Inspired!')).toBe('linear-inspired');
    expect(slugifyName('Café Ünïcode')).toBe('cafe-unicode');
    expect(slugifyName('***')).toBe('design-system');
    expect(slugifyName('a'.repeat(100)).length).toBe(64);
  });
});
