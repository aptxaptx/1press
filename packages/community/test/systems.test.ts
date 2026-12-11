import { describe, expect, it } from 'vitest';
import {
  parseEasing,
  parseShadow,
  sampleSystem,
  sampleTokens,
  validateComponents,
  validateRules,
  validateSystem,
  validateTokens,
} from '../src/systems';

const clone = <T>(v: T): T => structuredClone(v);

describe('design system schema', () => {
  it('the sample system is valid', () => {
    expect(validateSystem(sampleSystem())).toEqual({ ok: true, errors: [] });
  });

  it('rejects non-objects', () => {
    expect(validateSystem(null).ok).toBe(false);
    expect(validateTokens([]).errors).toEqual(['tokens must be an object']);
    expect(validateComponents({}).ok).toBe(false);
    expect(validateRules('rule').ok).toBe(false);
  });

  it('requires every color role in light and dark', () => {
    const t = clone(sampleTokens());
    delete t.color.dark.accent;
    const r = validateTokens(t);
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('tokens.color.dark.accent is required');
  });

  it('rejects colors that are not hex and token names that are not kebab case', () => {
    const t = clone(sampleTokens());
    t.color.light.canvas = 'lavender';
    t.color.light['Brand Blue'] = '#0000ff';
    const r = validateTokens(t);
    expect(r.errors).toContain('tokens.color.light.canvas must be a hex color like #5b45e0');
    expect(r.errors.some((e) => e.includes('Brand Blue: names use lowercase'))).toBe(true);
  });

  it('validates ramps', () => {
    const t = clone(sampleTokens());
    t.color.ramps = {
      light: { violet: { '50': '#f5f3ff', '500': '#5b45e0' } },
      dark: { violet: { '50': 'x' } },
    };
    expect(validateTokens(t).errors).toEqual([
      'tokens.color.ramps.dark.violet.50 must be a hex color',
    ]);
  });

  it('checks fonts, type scale, spacing grid and radius', () => {
    const t = clone(sampleTokens());
    delete (t.type.fonts as Record<string, unknown>).heading;
    t.type.fonts.body = { stack: ['Inter; } body { color: red'], weight: 450 };
    t.type.scale.body = { size: -1, lineHeight: 9, weight: 400, font: 'nope' };
    t.spacing.base = 5;
    t.radius.card = -2;
    const { errors } = validateTokens(t);
    expect(errors).toEqual(
      expect.arrayContaining([
        'tokens.type.fonts.heading is required',
        'tokens.type.fonts.body.stack[0] must be a plain font name',
        'tokens.type.fonts.body.weight must be 100 to 900 in steps of 100',
        'tokens.type.scale.body.size must be px above 0',
        'tokens.type.scale.body.lineHeight must be a multiplier between 0 and 4',
        'tokens.type.scale.body.font must name a font in type.fonts',
        'tokens.spacing.base must be 4 or 8',
        'tokens.radius.card must be px at or above 0',
      ]),
    );
    // headings that point at a missing heading font are also flagged
    expect(errors.filter((e) => e.endsWith('.font must name a font in type.fonts')).length).toBe(4);
  });

  it('parses shadows and rejects anything that could escape a CSS declaration', () => {
    expect(parseShadow('0 1px 2px rgba(0, 0, 0, 0.1), inset 0 0 0 1px #e3e1f0')).toEqual([
      { inset: false, x: 0, y: 1, blur: 2, spread: 0, color: 'rgba(0, 0, 0, 0.1)' },
      { inset: true, x: 0, y: 0, blur: 0, spread: 1, color: '#e3e1f0' },
    ]);
    expect(parseShadow('none')).toEqual([]);
    expect(parseShadow('0 1px #000; } body { color: red')).toBeNull();
    expect(parseShadow('0 #000')).toBeNull();
    const t = clone(sampleTokens());
    t.shadow.float = 'url(javascript:alert(1))';
    expect(validateTokens(t).errors[0]).toMatch(/tokens.shadow.float must be a CSS box-shadow/);
  });

  it('parses easing keywords and cubic beziers', () => {
    expect(parseEasing('ease-out')).toEqual([0, 0, 0.58, 1]);
    expect(parseEasing('cubic-bezier(0.2, 0, 0, 1)')).toEqual([0.2, 0, 0, 1]);
    expect(parseEasing('cubic-bezier(2, 0, 0, 1)')).toBeNull();
    expect(parseEasing('bounce')).toBeNull();
    const t = clone(sampleTokens());
    t.motion.easing.out = 'springy';
    t.motion.duration.slow = 99999;
    expect(validateTokens(t).errors).toEqual([
      'tokens.motion.duration.slow must be ms from 0 to 10000',
      'tokens.motion.easing.out must be a keyword like ease-out or cubic-bezier(a, b, c, d)',
    ]);
  });

  it('checks components and rules', () => {
    expect(
      validateComponents([
        { name: 'Button', description: 'Primary pill.' },
        { name: 'button', description: 'Again.' },
        { name: '', description: 'x' },
        { name: 'Card', description: 'ok', variants: ['flat', 3] },
      ]).errors,
    ).toEqual([
      'components[1].name "button" is listed twice',
      'components[2].name must be plain text up to 60 characters',
      'components[3].variants[1] must be plain text',
    ]);
    expect(validateRules(['One action.', 'two\nlines', 'close */ comment']).errors).toEqual([
      'rules[1] must be one line of plain text up to 300 characters',
      'rules[2] must be one line of plain text up to 300 characters',
    ]);
  });

  it('checks slug, name, version, prompt and credit', () => {
    const r = validateSystem({
      ...sampleSystem(),
      slug: 'Bad Slug',
      name: 'Name */ evil',
      version: 0,
      prompt: '  ',
      credit: {
        creator: { name: 'Ada', url: 'javascript:alert(1)' },
        forkedFrom: { slug: 'ok', name: '' },
        inspiredBy: { name: 'Linear', url: 'ftp://x' },
      },
    });
    expect(r.errors).toEqual([
      'slug must use lowercase letters, digits and -',
      'name must be plain text up to 80 characters',
      'version must be a whole number from 1',
      'prompt is required',
      'credit.creator.url must be an http(s) link',
      'credit.forkedFrom needs a slug and a name',
      'credit.inspiredBy needs a name and an http(s) link',
    ]);
  });
});
