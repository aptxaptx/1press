import { describe, expect, it } from 'vitest';
import type { PageSample } from '@1press/taste';
import { extractDesignSystem, normalizeFamily } from '../src/analyze/design-system';
import { ocrTextFromSample, OCR_MAX_CHARS } from '../src/analyze/ocr';
import { screenColors } from '../src/analyze/colors';
import { heuristicTags, deriveAppName } from '../src/analyze/tagger-heuristic';
import { needsCurator, tagScreen } from '../src/analyze/tag';
import { costCents } from '../src/analyze/cost';
import {
  CATEGORIES,
  SCREEN_TYPES,
  STYLES,
  UI_ELEMENTS,
  isScreenType,
  isUiElement,
  nearestSlug,
} from '../src/analyze/vocab';
import { docsSample, el, pricingSample, signInSample } from './fixtures/analyze-samples';

const role = (ds: ReturnType<typeof extractDesignSystem>, r: string): string | undefined =>
  ds.palette.find((p) => p.role === r)?.hex;

describe('vocab', () => {
  it('has the section 10 coverage with unique kebab slugs', () => {
    expect(SCREEN_TYPES.length).toBeGreaterThanOrEqual(60);
    expect(UI_ELEMENTS.length).toBeGreaterThanOrEqual(100);
    expect(STYLES.length).toBeGreaterThanOrEqual(12);
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(12);
    for (const list of [SCREEN_TYPES, UI_ELEMENTS, STYLES, CATEGORIES]) {
      const slugs = list.map((t) => t.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    expect(isScreenType('pricing')).toBe(true);
    expect(isUiElement('billing-toggle')).toBe(true);
    expect(isUiElement('pricing')).toBe(false);
  });

  it('maps synonyms, plurals and typos to the nearest slug, drops nonsense', () => {
    expect(nearestSlug('screen_type', 'Login')).toBe('sign-in');
    expect(nearestSlug('screen_type', 'Sign Up')).toBe('sign-up');
    expect(nearestSlug('ui_element', 'navigation')).toBe('navbar');
    expect(nearestSlug('ui_element', 'testimonials')).toBe('testimonial');
    expect(nearestSlug('ui_element', 'acordion')).toBe('accordion');
    expect(nearestSlug('ui_element', 'pricing_table')).toBe('pricing-table');
    expect(nearestSlug('ui_element', 'quantum flux capacitor')).toBeNull();
    expect(nearestSlug('style', 'glassmorphism')).toBe('glassy');
  });
});

describe('extractDesignSystem', () => {
  it('assigns palette roles from the pricing fixture', () => {
    const ds = extractDesignSystem([pricingSample('light')]);
    expect(role(ds, 'background')).toBe('#ffffff');
    expect(role(ds, 'surface')).toBe('#f6f5fc');
    expect(role(ds, 'text')).toBe('#1c1b3a');
    expect(role(ds, 'muted')).toBe('#5d5b7a');
    expect(role(ds, 'accent')).toBe('#5b45e0');
    expect(role(ds, 'border')).toBe('#e3e1f0');
    for (const p of ds.palette) expect(p.share).toBeGreaterThanOrEqual(0);
  });

  it('clusters near-identical colors into one palette entry', () => {
    const s = pricingSample('light');
    s.elements.push(
      el({
        tag: 'p',
        text: 'x'.repeat(50),
        color: 'rgb(30, 28, 60)',
        effectiveBackground: 'rgb(255,255,255)',
      }),
    );
    const ds = extractDesignSystem([s]);
    expect(ds.palette.filter((p) => p.hex === '#1e1c3c')).toHaveLength(0);
    expect(role(ds, 'text')).toBe('#1c1b3a');
  });

  it('extracts fonts, type scale, weights, spacing, radius, shadows and components', () => {
    const ds = extractDesignSystem([pricingSample('light')]);
    expect(ds.fonts.find((f) => f.role === 'heading')?.family).toBe('Fraunces');
    expect(ds.fonts.find((f) => f.role === 'body')?.family).toBe('Inter');
    expect(ds.typeScale.map((t) => t.size)).toEqual([14, 16, 20, 28, 40, 56]);
    expect(ds.weights).toEqual([400, 500, 600]);
    expect(ds.spacing.base).toBe(8);
    expect(ds.spacing.values).toContain(16);
    expect(ds.radius).toEqual([10, 16, 9999]);
    expect(ds.shadows).toEqual(['rgba(28, 27, 58, 0.06) 0px 1px 2px 0px']);
    const kinds = ds.components.map((c) => c.kind);
    expect(kinds).toEqual([...kinds].sort());
    const button = ds.components.find((c) => c.kind === 'button');
    expect(button?.sample.background).toBe('#5b45e0');
    expect(button?.sample.radius).toBe(10);
    expect(ds.components.find((c) => c.kind === 'card')?.count).toBeGreaterThanOrEqual(3);
  });

  it('detects the mono font on docs and a 4px grid when values are off the 8 grid', () => {
    const ds = extractDesignSystem([docsSample()]);
    expect(ds.fonts.find((f) => f.role === 'mono')?.family).toBe('JetBrains Mono');
    const s = signInSample();
    s.elements = s.elements.map((e) => ({ ...e, padding: [12, 20, 12, 20], margin: [0, 0, 4, 0] }));
    expect(extractDesignSystem([s]).spacing.base).toBe(4);
  });

  it('fills dark from the dark sample and is deterministic', () => {
    const a = extractDesignSystem([pricingSample('light'), pricingSample('dark')]);
    const b = extractDesignSystem([pricingSample('light'), pricingSample('dark')]);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.dark).toEqual({ background: '#14132a', text: '#eeedf9' });
    expect(role(a, 'background')).toBe('#ffffff');
    expect(extractDesignSystem([pricingSample('light')]).dark).toBeNull();
    // Dark-only input: dark tokens drive the palette and dark mirrors them.
    const d = extractDesignSystem([pricingSample('dark')]);
    expect(role(d, 'background')).toBe('#14132a');
    expect(d.dark).toEqual({ background: '#14132a', text: '#eeedf9' });
  });

  it('handles an empty sample', () => {
    const empty: PageSample = { ...signInSample(), elements: [], text: '', headings: [] };
    const ds = extractDesignSystem([empty]);
    expect(ds.palette).toEqual([]);
    expect(ds.spacing).toEqual({ base: null, values: [] });
  });

  it('normalizes font family lists', () => {
    expect(normalizeFamily('"Inter Var", ui-sans-serif, system-ui')).toBe('Inter Var');
    expect(normalizeFamily("'SF Mono', monospace")).toBe('SF Mono');
    expect(normalizeFamily('system-ui, sans-serif')).toBe('system-ui');
  });
});

describe('ocr and colors', () => {
  it('collapses whitespace and caps at 20,000 chars', () => {
    const s = signInSample();
    expect(ocrTextFromSample({ ...s, text: '  Hello \n\n world  ' })).toBe('Hello world');
    const long = ocrTextFromSample({ ...s, text: 'word '.repeat(10_000) });
    expect(long.length).toBeLessThanOrEqual(OCR_MAX_CHARS);
    expect(long.endsWith('word')).toBe(true);
    expect(ocrTextFromSample({ ...s, text: '' })).toContain('Welcome back');
  });

  it('returns the top 6 hex colors, role colors first', () => {
    const c = screenColors(pricingSample());
    expect(c).toHaveLength(6);
    expect(c.slice(0, 3)).toEqual(['#ffffff', '#1c1b3a', '#5d5b7a']);
    expect(c).toContain('#5b45e0');
    for (const h of c) expect(h).toMatch(/^#[0-9a-f]{6}$/);
    expect(screenColors(extractDesignSystem([pricingSample()]))).toEqual(c);
  });
});

describe('heuristicTags', () => {
  const tag = (s: PageSample) => heuristicTags({ url: s.url, title: s.title, sample: s });

  it('tags the pricing page', () => {
    const t = tag(pricingSample());
    expect(t.screenType).toBe('pricing');
    expect(t.uiElements.slice(0, 3)).toEqual(['pricing-table', 'billing-toggle', 'plan-card']);
    expect(t.uiElements).toEqual(
      expect.arrayContaining(['faq', 'navbar', 'footer', 'button-primary']),
    );
    expect(t.title).toBe('Acme pricing page');
    expect(t.altText).toBe('Acme pricing page with pricing table, billing toggle and plan card');
    expect(t.summary).toMatch(/^The Acme pricing page leads with "Plans for teams of every size"/);
    expect(t.confidence).toBeGreaterThanOrEqual(0.6);
    expect(t.tagger).toBe('heuristic');
    expect(needsCurator(t)).toBe(false);
  });

  it('tags the sign-in page', () => {
    const t = tag(signInSample());
    expect(t.screenType).toBe('sign-in');
    expect(t.uiElements).toEqual(
      expect.arrayContaining(['form', 'password-input', 'social-login']),
    );
    expect(t.title).toBe('Acme sign in page');
  });

  it('tags the docs page', () => {
    const t = tag(docsSample());
    expect(t.screenType).toBe('docs');
    expect(t.uiElements).toEqual(
      expect.arrayContaining([
        'sidebar',
        'code-block',
        'search-field',
        'breadcrumb',
        'table-of-contents',
      ]),
    );
    expect(t.uiElements).not.toContain('hero');
  });

  it('adds dark style for the dark variant and keeps every slug in the vocabulary', () => {
    const t = tag(pricingSample('dark'));
    expect(t.styles).toContain('dark');
    expect(tag(pricingSample()).styles).not.toContain('dark');
    for (const s of [pricingSample(), signInSample(), docsSample(), pricingSample('dark')]) {
      const x = tag(s);
      expect(isScreenType(x.screenType)).toBe(true);
      for (const e of x.uiElements) expect(isUiElement(e)).toBe(true);
    }
  });

  it('is deterministic', () => {
    for (const f of [pricingSample, signInSample, docsSample]) expect(tag(f())).toEqual(tag(f()));
  });

  it('is unsure about a bare page with weak signals', () => {
    const s: PageSample = {
      ...signInSample(),
      url: 'https://acme.dev/x/y',
      title: 'Acme',
      headings: [],
      text: 'Hello there',
      elements: [el({ tag: 'div', text: 'Hello there' })],
    };
    const t = tag(s);
    expect(t.screenType).toBe('other');
    expect(t.confidence).toBeLessThan(0.6);
    expect(needsCurator(t)).toBe(true);
    expect(t.title).toBe('Acme page');
  });

  it('uses the root path as a home signal and derives app names', () => {
    const s = {
      ...docsSample(),
      url: 'https://linear.app/',
      title: 'Linear – Plan and build products',
      headings: [{ level: 1, text: 'Plan the present. Build the future.' }],
    };
    const t = heuristicTags({ url: s.url, title: s.title, sample: s });
    expect(t.screenType).toBe('home');
    expect(t.title).toBe('Linear home page');
    expect(deriveAppName('https://www.notion.so/pricing', 'Pricing')).toBe('Notion');
    expect(deriveAppName('https://app.mercury.com/login', 'Log in')).toBe('Mercury');
    expect(
      heuristicTags({ url: s.url, title: s.title, sample: s, appName: 'Linear Inc' }).title,
    ).toBe('Linear Inc home page');
  });
});

describe('tagScreen and cost', () => {
  it('uses the heuristic tagger when not live', async () => {
    const s = pricingSample();
    const r = await tagScreen({ url: s.url, title: s.title, sample: s }, { live: false });
    expect(r.tags.tagger).toBe('heuristic');
    expect(r.usage).toBeNull();
  });

  it('prices tokens per model', () => {
    expect(
      costCents('claude-haiku-5-5', { input_tokens: 1_000_000, output_tokens: 0 }),
    ).toBeCloseTo(10);
    expect(
      costCents('claude-haiku-5-5', { input_tokens: 0, output_tokens: 1_000_000 }),
    ).toBeCloseTo(50);
    expect(costCents('unknown-model', { input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(
      400,
    );
  });
});
