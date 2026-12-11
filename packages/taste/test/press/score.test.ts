import { describe, expect, it } from 'vitest';
import { RULE_WEIGHTS, scorePage, sortMarks, topMarks } from '../../src/press/score';
import type { Mark, PageSample, StyleSample } from '../../src/sample';

function el(p: Partial<StyleSample>): StyleSample {
  return {
    tag: 'div',
    text: '',
    box: { x: 0, y: 0, w: 100, h: 20 },
    fontFamily: 'Fraunces, serif',
    fontSize: 16,
    fontWeight: 400,
    lineHeight: null,
    letterSpacing: null,
    textTransform: 'none',
    color: '#1c1b3a',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    effectiveBackground: '#ffffff',
    backgroundImage: 'none',
    borderRadius: 0,
    boxShadow: 'none',
    margin: [0, 0, 0, 0],
    padding: [0, 0, 0, 0],
    gap: null,
    interactive: false,
    role: null,
    effects: '',
    ...p,
  };
}

function page(elements: StyleSample[], extra: Partial<PageSample> = {}): PageSample {
  const headings = elements
    .filter((e) => /^h[1-6]$/.test(e.tag))
    .map((e) => ({ level: Number(e.tag.slice(1)), text: e.text }));
  return {
    url: 'https://x.dev',
    title: 'X',
    viewport: { width: 1440, height: 900 },
    theme: 'light',
    elements,
    headings,
    text: elements
      .map((e) => e.text)
      .filter(Boolean)
      .join(' '),
    focusVisible: true,
    rootVars: {},
    ...extra,
  };
}

const BODY = 'Bricolage Grotesque, sans-serif';
const HEAD = 'Fraunces, serif';

/** A restrained page: 4 sizes, 2 families, 2 weights, one accent, 4px grid, one h1. */
function cleanElements(): StyleSample[] {
  const els: StyleSample[] = [
    el({ tag: 'body', box: { x: 0, y: 0, w: 1440, h: 3000 }, backgroundColor: '#ffffff' }),
    el({ tag: 'nav', box: { x: 100, y: 0, w: 1240, h: 64 }, padding: [12, 16, 12, 16] }),
    el({
      tag: 'a',
      text: 'Library',
      interactive: true,
      role: 'link',
      fontFamily: BODY,
      box: { x: 120, y: 10, w: 80, h: 44 },
      padding: [12, 8, 12, 8],
    }),
    el({
      tag: 'h1',
      text: 'Find great pricing pages',
      fontFamily: HEAD,
      fontSize: 56,
      fontWeight: 500,
      box: { x: 100, y: 120, w: 1240, h: 64 },
      margin: [0, 0, 24, 0],
    }),
    el({
      tag: 'p',
      text: 'A library of real product screens, credited to the teams who made them.',
      fontFamily: BODY,
      fontSize: 20,
      box: { x: 100, y: 200, w: 800, h: 32 },
      margin: [0, 0, 16, 0],
    }),
    el({
      tag: 'button',
      text: 'Search the library',
      interactive: true,
      role: 'button',
      fontFamily: BODY,
      fontWeight: 500,
      color: '#ffffff',
      backgroundColor: '#5b45e0',
      borderRadius: 22,
      box: { x: 100, y: 260, w: 200, h: 44 },
      padding: [12, 24, 12, 24],
    }),
  ];
  for (let i = 0; i < 6; i++) {
    els.push(
      el({
        tag: 'h2',
        text: `Section ${i + 1}`,
        fontFamily: HEAD,
        fontSize: 28,
        fontWeight: 500,
        box: { x: 100, y: 1000 + i * 300, w: 1240, h: 36 },
        margin: [48, 0, 16, 0],
      }),
      el({
        tag: 'p',
        text: 'Each screen shows why it works, with tokens and a prompt you can copy into your tool.',
        fontFamily: BODY,
        box: { x: 100, y: 1050 + i * 300, w: 800, h: 52 },
        margin: [0, 0, 16, 0],
      }),
      el({
        tag: 'div',
        box: { x: 100, y: 1120 + i * 300, w: 400, h: 120 },
        borderRadius: 16,
        backgroundColor: '#f3f2fa',
        padding: [24, 24, 24, 24],
        gap: 12,
      }),
      el({
        tag: 'span',
        text: 'Pulled 1,240 times',
        fontFamily: BODY,
        fontSize: 14,
        color: '#5d5b7a',
        effectiveBackground: '#f3f2fa',
        box: { x: 124, y: 1144 + i * 300, w: 160, h: 20 },
      }),
      el({
        tag: 'a',
        text: 'Open pattern',
        interactive: true,
        role: 'link',
        fontFamily: BODY,
        color: '#5b45e0',
        box: { x: 124, y: 1180 + i * 300, w: 120, h: 44 },
        borderRadius: 10,
        padding: [12, 16, 12, 16],
      }),
    );
  }
  return els;
}

function rulesFiring(s: PageSample): string[] {
  return scorePage(s).marks.map((m) => m.rule);
}

function markFor(s: PageSample, rule: string): Mark | undefined {
  return scorePage(s).marks.find((m) => m.rule === rule);
}

describe('scorePage on whole pages', () => {
  it('scores a clean, restrained page at 80 or more with no marks', () => {
    const r = scorePage(page(cleanElements()));
    expect(r.marks).toEqual([]);
    expect(r.score).toBeGreaterThanOrEqual(80);
    for (const v of Object.values(r.rules)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(Object.keys(r.rules).sort()).toEqual(Object.keys(RULE_WEIGHTS).sort());
  });

  it('scores a messy page under 50', () => {
    const els: StyleSample[] = [];
    const fams = ['Inter', 'Poppins', 'Montserrat', 'Lato', 'Oswald', 'Raleway'];
    const sizes = [11, 12, 13, 15, 17, 18, 19, 22, 26, 30, 34, 44, 48];
    const hues = ['#e11d48', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#ec4899', '#84cc16'];
    for (let i = 0; i < 40; i++) {
      els.push(
        el({
          tag: i % 5 === 0 ? 'h1' : 'p',
          text:
            i % 5 === 0
              ? `Supercharge your workflow ${i} 🚀`
              : 'Seamless, revolutionary, next-level tools',
          fontFamily: `${fams[i % fams.length]}, sans-serif`,
          fontSize: sizes[i % sizes.length],
          fontWeight: [300, 400, 500, 600, 700, 800][i % 6],
          color: i % 3 === 0 ? '#bbbbbb' : hues[i % hues.length],
          backgroundColor: hues[(i + 2) % hues.length],
          effectiveBackground: '#ffffff',
          backgroundImage: i % 4 === 0 ? 'linear-gradient(90deg, #6366f1, #a855f7)' : 'none',
          borderRadius: [3, 5, 7, 9, 11, 13, 15][i % 7],
          boxShadow: i % 2 === 0 ? `rgba(0, 0, 0, 0.4) 0px 10px ${30 + i}px 0px` : 'none',
          padding: [5, 7, 9, 13],
          margin: [3, 0, 11, 0],
          box: { x: 100 + (i % 6) * 37, y: i * 60, w: 700, h: 40 },
          effects: i % 3 === 0 ? 'text-shadow:rgba(0, 0, 0, 0.5) 0px 2px 4px' : '',
        }),
        el({
          tag: 'button',
          text: `Get started ${i}`,
          interactive: true,
          role: 'button',
          backgroundColor: '#7c3aed',
          color: '#ffffff',
          box: { x: 900, y: i * 20, w: 90, h: 30 },
          fontFamily: 'Inter, sans-serif',
        }),
      );
    }
    const r = scorePage(page(els, { focusVisible: false }));
    expect(r.score).toBeLessThan(50);
    expect(r.marks.length).toBeGreaterThan(8);
  });

  it('is deterministic', () => {
    const s = page(cleanElements());
    expect(scorePage(s)).toEqual(scorePage(s));
  });

  it('handles an empty page', () => {
    const r = scorePage(page([]));
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.marks.map((m) => m.rule)).toEqual(['hierarchy']);
  });
});

describe('rules', () => {
  it('typeScale fires above 6 sizes and not at 4', () => {
    expect(rulesFiring(page(cleanElements()))).not.toContain('typeScale');
    const els = cleanElements();
    for (const s of [11, 12, 13, 15, 17, 19, 22, 26])
      els.push(el({ tag: 'span', text: 'x', fontSize: s, fontFamily: BODY }));
    const m = markFor(page(els), 'typeScale');
    expect(m?.title).toBe('Too many type sizes');
    expect(m?.detail).toMatch(/13 distinct font sizes; the standard is about 4/);
    expect(m?.learn).toBe('foundations/type-scale');
    expect(m?.evidence?.length).toBeLessThanOrEqual(5);
  });

  it('typefaces fires above 2 families and ignores generic and icon fonts', () => {
    const base = cleanElements();
    base.push(
      el({ text: 'x', fontFamily: 'Material Icons' }),
      el({ text: 'y', fontFamily: 'monospace' }),
    );
    expect(rulesFiring(page(base))).not.toContain('typefaces');
    const els = cleanElements();
    els.push(
      el({ text: 'a', fontFamily: '"Lobster", cursive' }),
      el({ text: 'b', fontFamily: 'Oswald' }),
    );
    const m = markFor(page(els), 'typefaces');
    expect(m?.detail).toMatch(/^4 font families/);
    expect(m?.learn).toBe('foundations/typography');
  });

  it('weights fires above 3 weights', () => {
    const els = cleanElements();
    els.push(
      el({ text: 'a', fontWeight: 700, fontFamily: BODY }),
      el({ text: 'b', fontWeight: 300, fontFamily: BODY }),
    );
    expect(markFor(page(els), 'weights')?.detail).toMatch(/^4 font weights/);
    expect(rulesFiring(page(cleanElements()))).not.toContain('weights');
  });

  it('colors fires with many hues and not with one accent plus status colors', () => {
    const ok = cleanElements();
    ok.push(el({ text: 'Saved', color: '#1f8a5b' }), el({ text: 'Saved', color: '#1f8a5b' }));
    ok.push(el({ text: 'Error', color: '#c2413a' }), el({ text: 'Error', color: '#c2413a' }));
    expect(rulesFiring(page(ok))).not.toContain('colors');
    const bad = cleanElements();
    for (const c of ['#e11d48', '#f59e0b', '#10b981', '#0ea5e9', '#ec4899', '#84cc16']) {
      bad.push(el({ backgroundColor: c }), el({ backgroundColor: c }));
    }
    const m = markFor(page(bad), 'colors');
    expect(m?.title).toBe('Too many accent colors');
    expect(m?.learn).toBe('foundations/color');
  });

  it('contrast counts failing text, suggests a passing color, and passes large text at 3:1', () => {
    const els = cleanElements();
    els.push(el({ tag: 'p', text: 'Faint caption', color: '#aaaaaa', fontSize: 14 }));
    els.push(
      el({
        tag: 'h2',
        text: 'Big gray',
        color: '#949494',
        fontSize: 28,
        fontFamily: HEAD,
        fontWeight: 500,
      }),
    );
    const m = markFor(page(els), 'contrast');
    expect(m).toBeDefined();
    expect(m?.detail).toMatch(/^1 text element of \d+ fall below WCAG AA; the worst is 2\.\d\d:1/);
    expect(m?.fix).toMatch(/change #aaaaaa to #[0-9a-f]{6} on #ffffff/);
    expect(m?.learn).toBe('foundations/contrast');
    expect(m?.severity).toBe('low');
    expect(rulesFiring(page(cleanElements()))).not.toContain('contrast');
  });

  it('contrast is high severity when many elements fail', () => {
    const els = cleanElements();
    for (let i = 0; i < 6; i++) els.push(el({ tag: 'p', text: `Faint ${i}`, color: '#cccccc' }));
    const m = markFor(page(els), 'contrast');
    expect(m?.severity).toBe('high');
    expect(m?.evidence?.length).toBe(1); // identical failures are merged
  });

  it('contrast skips text on gradient or image backgrounds', () => {
    const els = cleanElements();
    els.push(el({ text: 'On photo', color: '#cccccc', backgroundImage: 'url(a.jpg)' }));
    expect(rulesFiring(page(els))).not.toContain('contrast');
  });

  it('aiDefault needs several signals together', () => {
    const fontOnly = cleanElements().map((e) => ({ ...e, fontFamily: 'Inter, sans-serif' }));
    expect(rulesFiring(page(fontOnly))).not.toContain('aiDefault');
    const els = fontOnly.slice();
    els.push(
      el({
        tag: 'section',
        backgroundImage: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
        box: { x: 0, y: 0, w: 1440, h: 800 },
      }),
    );
    expect(rulesFiring(page(els))).not.toContain('aiDefault'); // font + gradient only
    els.push(
      el({
        tag: 'h2',
        text: 'The all-in-one platform for teams',
        fontFamily: 'Inter',
        fontSize: 28,
        box: { x: 100, y: 300, w: 1240, h: 40 },
      }),
    );
    const m = markFor(page(els), 'aiDefault');
    expect(m?.title).toBe('Looks like a default AI template');
    expect(m?.detail).toMatch(/^3 of 4 template signals/);
  });

  it('emoji fires for emoji in buttons and headings, not for (c) or arrows', () => {
    const ok = cleanElements();
    ok.push(
      el({
        tag: 'button',
        text: 'Next →',
        interactive: true,
        box: { x: 0, y: 2000, w: 100, h: 44 },
      }),
    );
    ok.push(el({ tag: 'li', text: '© 2026 1press ✓' }));
    expect(rulesFiring(page(ok))).not.toContain('emoji');
    const bad = cleanElements();
    bad.push(
      el({ tag: 'h3', text: '🚀 Fast' }),
      el({ tag: 'li', text: '✨ Magic' }),
      el({
        tag: 'button',
        text: '🔥 Hot',
        interactive: true,
        box: { x: 0, y: 2000, w: 100, h: 44 },
      }),
    );
    const m = markFor(page(bad), 'emoji');
    expect(m?.severity).toBe('medium');
    expect(m?.detail).toMatch(/^3 heading, button or list items use emoji/);
    expect(m?.evidence).toHaveLength(3);
  });

  it('radius fires with many radii and treats pills as one value', () => {
    const ok = cleanElements();
    ok.push(
      el({ borderRadius: 9999, box: { x: 0, y: 0, w: 80, h: 30 } }),
      el({ borderRadius: 15, box: { x: 0, y: 0, w: 30, h: 30 } }),
    );
    expect(rulesFiring(page(ok))).not.toContain('radius');
    const bad = cleanElements();
    for (const r of [2, 4, 6, 8, 12])
      bad.push(el({ borderRadius: r, box: { x: 0, y: 0, w: 200, h: 100 } }));
    expect(markFor(page(bad), 'radius')?.detail).toMatch(/^8 different corner radii/);
  });

  it('shadows fires on several heavy shadows, not on one soft shadow', () => {
    const ok = cleanElements();
    ok.push(el({ boxShadow: 'rgba(28, 27, 58, 0.08) 0px 2px 8px 0px' }));
    expect(rulesFiring(page(ok))).not.toContain('shadows');
    const bad = cleanElements();
    bad.push(
      el({ boxShadow: 'rgba(0, 0, 0, 0.5) 0px 20px 40px 0px' }),
      el({
        boxShadow: 'rgba(0, 0, 0, 0.35) 0px 10px 30px 0px, rgba(0, 0, 0, 0.1) 0px 1px 2px 0px',
      }),
    );
    expect(markFor(page(bad), 'shadows')?.detail).toMatch(/2 of them heavy/);
  });

  it('effects fires on gradients, blurs and text shadows beyond two', () => {
    const ok = cleanElements();
    ok.push(el({ tag: 'header', effects: 'backdrop-filter:blur(8px)' }));
    expect(rulesFiring(page(ok))).not.toContain('effects');
    const bad = cleanElements();
    bad.push(
      el({ backgroundImage: 'linear-gradient(red, blue)' }),
      el({ backgroundImage: 'radial-gradient(circle, #fff, #000)' }),
      el({ effects: 'filter:blur(40px)' }),
      el({ tag: 'h2', text: 'Glow', effects: 'text-shadow:rgb(255, 0, 255) 0px 0px 12px' }),
    );
    const m = markFor(page(bad), 'effects');
    expect(m?.detail).toBe('2 gradients, 1 blur filter and 1 text shadow.');
  });

  it('spacing fires when many values are off the 4px grid and ignores auto-centering margins', () => {
    const ok = cleanElements();
    ok.push(el({ margin: [0, 237, 0, 237] }), el({ padding: [1, 2, 1, 2] }));
    expect(rulesFiring(page(ok))).not.toContain('spacing');
    const bad = cleanElements();
    for (let i = 0; i < 20; i++)
      bad.push(el({ padding: [7, 13, 7, 13], margin: [0, 0, 11, 0], gap: 10 }));
    const m = markFor(page(bad), 'spacing');
    expect(m?.title).toBe('Spacing is off the 4px grid');
    expect(m?.evidence?.[0]).toMatch(/^(7|13)px/);
  });

  it('alignment fires when text blocks start at many left edges', () => {
    const bad = cleanElements();
    for (const x of [140, 180, 220, 260, 300]) {
      bad.push(
        el({ tag: 'p', text: 'Body', box: { x, y: 0, w: 700, h: 20 } }),
        el({ tag: 'p', text: 'Body', box: { x, y: 40, w: 700, h: 20 } }),
      );
    }
    expect(markFor(page(bad), 'alignment')?.learn).toBe('foundations/grids');
    expect(rulesFiring(page(cleanElements()))).not.toContain('alignment');
  });

  it('eyebrow fires when small tracked uppercase labels precede many headings', () => {
    const label = (t: string): StyleSample =>
      el({ tag: 'span', text: t, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' });
    const few = cleanElements();
    few.push(label('Features'), el({ tag: 'h2', text: 'A', fontSize: 28 }));
    expect(rulesFiring(page(few))).not.toContain('eyebrow');
    const many = cleanElements();
    for (const t of ['Features', 'Pricing', 'Teams', 'FAQ'])
      many.push(label(t), el({ tag: 'h2', text: t, fontSize: 28 }));
    expect(markFor(page(many), 'eyebrow')?.evidence).toEqual([
      '"Features"',
      '"Pricing"',
      '"Teams"',
      '"FAQ"',
    ]);
  });

  it('hype finds hype words in page text', () => {
    const s = page(cleanElements(), {
      text: 'A revolutionary, seamless and cutting-edge way to unleash 10x speed.',
    });
    const m = markFor(s, 'hype');
    expect(m?.detail).toMatch(/^5 hype words/);
    expect(m?.severity).toBe('medium');
    expect(m?.learn).toBe('principles/copy');
    expect(
      rulesFiring(page(cleanElements(), { text: 'Search real screens. Copy a prompt.' })),
    ).not.toContain('hype');
  });

  it('touch targets: small controls fire; inline links in paragraphs do not', () => {
    const ok = cleanElements();
    ok.push(
      el({
        tag: 'p',
        text: 'Read the full guidelines before you submit a screen.',
        box: { x: 100, y: 2500, w: 800, h: 26 },
      }),
      el({
        tag: 'a',
        text: 'guidelines',
        interactive: true,
        box: { x: 200, y: 2502, w: 70, h: 20 },
      }),
      el({ tag: 'a', text: 'Skip', interactive: true, box: { x: 0, y: 0, w: 1, h: 1 } }),
    );
    expect(rulesFiring(page(ok))).not.toContain('targets');
    const bad = cleanElements();
    for (let i = 0; i < 8; i++)
      bad.push(
        el({
          tag: 'button',
          text: 'x',
          interactive: true,
          box: { x: i * 30, y: 2000, w: 20, h: 20 },
        }),
      );
    const m = markFor(page(bad), 'targets');
    expect(m?.severity).toBe('high');
    expect(m?.detail).toMatch(/^8 of 16 interactive elements are under 44px; 8 are under 24px/);
    expect(m?.learn).toBe('interaction/touch-targets');
  });

  it('primary actions fire for several filled accent buttons above the fold only', () => {
    const btn = (y: number): StyleSample =>
      el({
        tag: 'a',
        text: 'Start',
        interactive: true,
        backgroundColor: '#5b45e0',
        color: '#fff',
        box: { x: 400, y, w: 120, h: 44 },
      });
    const below = cleanElements();
    below.push(btn(1500), btn(2000));
    expect(rulesFiring(page(below))).not.toContain('primaryActions');
    const above = cleanElements();
    above.push(btn(20), btn(500));
    const m = markFor(page(above), 'primaryActions');
    expect(m?.detail).toMatch(/^3 filled accent buttons above the fold/);
    expect(m?.learn).toBe('foundations/hierarchy');
  });

  it('focus is high severity only when focusVisible is false', () => {
    expect(rulesFiring(page(cleanElements(), { focusVisible: null }))).not.toContain('focus');
    const m = markFor(page(cleanElements(), { focusVisible: false }), 'focus');
    expect(m?.severity).toBe('high');
    expect(m?.learn).toBe('interaction/focus');
  });

  it('hierarchy fires for missing h1, multiple h1s and a flat type ramp', () => {
    const noH1 = cleanElements().filter((e) => e.tag !== 'h1');
    expect(markFor(page(noH1), 'hierarchy')?.detail).toMatch(/^The page has no h1/);
    const twoH1 = cleanElements();
    twoH1.push(el({ tag: 'h1', text: 'Again', fontSize: 56, fontFamily: HEAD, fontWeight: 500 }));
    expect(markFor(page(twoH1), 'hierarchy')?.detail).toMatch(/^The page has 2 h1 headings/);
    const flat = cleanElements().map((e) => (e.text ? { ...e, fontSize: 16 } : e));
    const m = markFor(page(flat), 'hierarchy');
    expect(m?.detail).toMatch(/1\.00x the body size/);
    expect(m?.fix).toMatch(/at least 32px/);
    const both = flat.filter((e) => e.tag !== 'h1');
    expect(markFor(page(both), 'hierarchy')?.severity).toBe('high');
  });
});

describe('marks', () => {
  function messy(): PageSample {
    const els = cleanElements().filter((e) => e.tag !== 'h1');
    for (let i = 0; i < 6; i++) els.push(el({ tag: 'p', text: `Faint ${i}`, color: '#cccccc' }));
    els.push(el({ tag: 'h3', text: '🚀 Fast' }));
    for (let i = 0; i < 8; i++)
      els.push(
        el({
          tag: 'button',
          text: 'x',
          interactive: true,
          box: { x: i * 30, y: 2000, w: 20, h: 20 },
        }),
      );
    return page(els, { focusVisible: false, text: 'A seamless way' });
  }

  it('are sorted by severity, then rule weight', () => {
    const r = scorePage(messy());
    const rank = { high: 0, medium: 1, low: 2 } as const;
    for (let i = 1; i < r.marks.length; i++) {
      const a = r.marks[i - 1]!;
      const b = r.marks[i]!;
      expect(rank[a.severity]).toBeLessThanOrEqual(rank[b.severity]);
      if (a.severity === b.severity)
        expect(RULE_WEIGHTS[a.rule]!).toBeGreaterThanOrEqual(RULE_WEIGHTS[b.rule]!);
    }
    expect(r.marks[0]?.rule).toBe('contrast');
  });

  it('have at most one per rule and complete fields in plain voice', () => {
    const r = scorePage(messy());
    const rules = r.marks.map((m) => m.rule);
    expect(new Set(rules).size).toBe(rules.length);
    for (const m of r.marks) {
      expect(m.title).toMatch(/^[A-Z][^A-Z]*$/u); // sentence case
      expect(m.title).not.toMatch(/\p{Extended_Pictographic}|!/u);
      expect(m.detail.length).toBeGreaterThan(10);
      expect(m.fix).toMatch(/\.$/);
      expect(m.learn).toMatch(/^(foundations|interaction|principles)\/[a-z-]+$/);
      expect((m.evidence ?? []).length).toBeLessThanOrEqual(5);
    }
  });

  it('topMarks returns the first n, one per rule', () => {
    const r = scorePage(messy());
    const top = topMarks(r);
    expect(top).toHaveLength(Math.min(5, r.marks.length));
    expect(top).toEqual(r.marks.slice(0, 5));
    expect(topMarks(r, 2)).toHaveLength(2);
    const dup = { ...r, marks: [...r.marks, { ...r.marks[0]!, severity: 'low' as const }] };
    expect(topMarks(dup, 50).filter((m) => m.rule === r.marks[0]!.rule)).toHaveLength(1);
  });

  it('sortMarks orders an unsorted list', () => {
    const mk = (rule: string, severity: Mark['severity']): Mark => ({
      rule,
      severity,
      title: 'T',
      detail: 'D',
      fix: 'F.',
      learn: 'principles/restraint',
    });
    const sorted = sortMarks([
      mk('radius', 'low'),
      mk('emoji', 'high'),
      mk('contrast', 'high'),
      mk('hype', 'medium'),
    ]);
    expect(sorted.map((m) => m.rule)).toEqual(['contrast', 'emoji', 'hype', 'radius']);
  });
});

describe('performance', () => {
  it('scores 1,500 elements in well under 50ms', () => {
    const els: StyleSample[] = [];
    for (let i = 0; i < 1500; i++) {
      const kind = i % 6;
      els.push(
        el({
          tag: ['p', 'a', 'h2', 'li', 'button', 'div'][kind],
          text: kind === 5 ? '' : `Item ${i} with some words in it`,
          interactive: kind === 1 || kind === 4,
          fontSize: [16, 14, 28, 16, 14, 16][kind],
          color: i % 7 === 0 ? '#999999' : '#1c1b3a',
          backgroundColor: kind === 4 ? '#5b45e0' : 'rgba(0, 0, 0, 0)',
          boxShadow: i % 50 === 0 ? `rgba(0, 0, 0, 0.3) 0px ${i % 9}px 24px 0px` : 'none',
          box: { x: 100 + (i % 3) * 400, y: i * 30, w: 360, h: kind === 1 ? 20 : 44 },
          padding: [i % 13, 8, 8, 8],
        }),
      );
    }
    const s = page(els);
    scorePage(s); // warm up
    const t0 = performance.now();
    const runs = 5;
    for (let i = 0; i < runs; i++) scorePage(s);
    const ms = (performance.now() - t0) / runs;
    expect(ms).toBeLessThan(50);
  });
});
