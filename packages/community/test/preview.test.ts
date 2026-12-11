import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/exports';
import { fontFamily, pickRadii, pickStep, previewVars, readableOn } from '../src/preview';
import { SEED_SYSTEMS } from '../src/seed-systems';
import { sampleSystem, sampleTokens, validateSystem } from '../src/systems';

describe('preview vars', () => {
  it('maps the sample tokens to scoped custom properties', () => {
    const v = previewVars(sampleTokens(), 'light');
    expect(v['--sys-canvas']).toBe('#f3f2fa');
    expect(v['--sys-accent']).toBe('#5b45e0');
    expect(v['--sys-on-accent']).toBe('#ffffff');
    expect(v['--sys-radius-control']).toBe('10px');
    expect(v['--sys-radius-card']).toBe('16px');
    expect(v['--sys-radius-pill']).toBe('9999px');
    expect(v['--sys-size-heading']).toBe('28px');
    expect(v['--sys-size-body']).toBe('16px');
    expect(v['--sys-duration']).toBe('200ms');
    expect(v['--sys-easing']).toBe('ease-out');
    expect(v['--sys-font-heading']).toBe('"Fraunces", "Georgia", serif');
  });

  it('uses the dark set and picks a readable color on a light accent', () => {
    const v = previewVars(sampleTokens(), 'dark');
    expect(v['--sys-canvas']).toBe('#14132a');
    expect(contrastRatio(v['--sys-accent']!, v['--sys-on-accent']!)).toBeGreaterThanOrEqual(4.5);
  });

  it('applies font aliases for self-hosted faces', () => {
    expect(fontFamily(['Fraunces', 'serif'], { Fraunces: 'var(--font-fraunces)' })).toBe(
      'var(--font-fraunces), serif',
    );
    expect(fontFamily(['Bad"Name', 'system-ui'])).toBe('"BadName", system-ui');
  });

  it('falls back to no shadow when the system has none', () => {
    const t = sampleTokens();
    t.shadow = {};
    expect(previewVars(t, 'light')['--sys-shadow']).toBe('none');
  });

  it('picks radii and type steps from unnamed scales', () => {
    expect(pickRadii({ sm: 4, lg: 12 })).toEqual({ control: 4, card: 12, pill: 4 });
    expect(pickRadii({ a: 2, b: 20, round: 9999 })).toEqual({ control: 2, card: 20, pill: 2 });
    expect(
      pickStep(
        {
          a: { size: 12, lineHeight: 1.4, weight: 400 },
          b: { size: 18, lineHeight: 1.4, weight: 400 },
        },
        [],
        16,
      )?.size,
    ).toBe(18);
    expect(pickStep({}, ['body'], 16)).toBeNull();
  });

  it('readableOn prefers the darker candidate on light backgrounds', () => {
    expect(readableOn('#f2895a', ['#17130f'])).toBe('#17130f');
    expect(readableOn('#1f6f52', ['#1a1f1c'])).toBe('#ffffff');
  });
});

describe('seed systems', () => {
  it('every seeded version is a valid system with readable accents', () => {
    for (const s of SEED_SYSTEMS) {
      s.versions.forEach((v, i) => {
        const sys = {
          ...sampleSystem(),
          slug: s.slug,
          name: s.name,
          description: s.description,
          version: i + 1,
          tokens: v.tokens,
          rules: v.rules,
          prompt: v.prompt,
          components: s.components,
          credit: {},
        };
        expect(validateSystem(sys).errors).toEqual([]);
        for (const mode of ['light', 'dark'] as const) {
          const c = v.tokens.color[mode];
          expect(contrastRatio(c.ink!, c.canvas!), `${s.slug} ${mode} ink`).toBeGreaterThanOrEqual(
            4.5,
          );
          expect(
            contrastRatio(c.muted!, c.surface!),
            `${s.slug} ${mode} muted`,
          ).toBeGreaterThanOrEqual(4.5);
          expect(
            contrastRatio(c.accent!, c.surface!),
            `${s.slug} ${mode} link`,
          ).toBeGreaterThanOrEqual(4.5);
          const pv = previewVars(v.tokens, mode);
          expect(
            contrastRatio(pv['--sys-accent']!, pv['--sys-on-accent']!),
            `${s.slug} ${mode} accent`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  });
});
