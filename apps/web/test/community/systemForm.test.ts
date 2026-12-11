import { describe, expect, it } from 'vitest';
import { sampleSystem } from '@1press/community/systems';
import { errorsFor, fromForm, toForm } from '../../lib/community/systemForm';

const draft = () => {
  const s = sampleSystem();
  return { tokens: s.tokens, components: s.components, rules: s.rules, prompt: s.prompt };
};

describe('system editor form', () => {
  it('round-trips a valid draft without errors', () => {
    const d = draft();
    const out = fromForm(toForm('1press', 'Calm and violet.', d));
    expect(out.errors).toEqual([]);
    expect(out.draft).toEqual(d);
  });

  it('reports bad colors and empty numbers in their section', () => {
    const f = toForm('Test', '', draft());
    f.colors[0]!.light = 'violet';
    f.scale[0]!.value.size = '';
    const { errors } = fromForm(f);
    expect(errorsFor('colors', errors)).toEqual([
      'tokens.color.light.canvas must be a hex color like #5b45e0',
    ]);
    expect(errorsFor('type', errors).some((e) => e.includes('size'))).toBe(true);
    expect(errorsFor('rules', errors)).toEqual([]);
  });

  it('flags duplicate and empty token names', () => {
    const f = toForm('Test', '', draft());
    f.radius[1]!.key = f.radius[0]!.key;
    f.spacing[0]!.key = ' ';
    const { errors } = fromForm(f);
    expect(errors).toContain('tokens.radius.control is listed twice');
    expect(errors).toContain('tokens.spacing.scale: every row needs a name');
  });

  it('drops blank rules and parses component variants', () => {
    const f = toForm('Test', '', draft());
    f.rules.push({ id: 'x', text: '   ' });
    f.components[0]!.variants = 'primary,  secondary , ';
    const { draft: d, errors } = fromForm(f);
    expect(errors).toEqual([]);
    expect(d.rules).toHaveLength(5);
    expect(d.components[0]!.variants).toEqual(['primary', 'secondary']);
  });

  it('requires a name and a prompt', () => {
    const f = toForm('', '', draft());
    f.prompt = ' ';
    const { errors } = fromForm(f);
    expect(errorsFor('details', errors)).toHaveLength(1);
    expect(errorsFor('prompt', errors)).toEqual(['prompt is required']);
  });
});
