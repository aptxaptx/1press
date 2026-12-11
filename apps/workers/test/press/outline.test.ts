import { describe, expect, it } from 'vitest';
import { getBuiltinTaste } from '@1press/taste/press/index';
import {
  extractOutline,
  prune,
  stripEmoji,
  type DomSnapshot,
  type SnapNode,
} from '../../src/press/outline';
import { renderReprint } from '../../src/press/reprint';

const tx = (x: string): SnapNode => ({ t: '#text', x });
const el = (t: string, attrs: Partial<SnapNode>, ...c: (SnapNode | string)[]): SnapNode => ({
  t,
  ...attrs,
  c: c.map((k) => (typeof k === 'string' ? tx(k) : k)),
});

export const SNAP: DomSnapshot = {
  title: 'Ledgerly | Bookkeeping for small teams',
  siteName: null,
  root: el(
    'body',
    {},
    el(
      'header',
      {},
      el(
        'a',
        { cls: 'logo' },
        el('img', { src: 'https://cdn.ledgerly.dev/logo.png', alt: 'Ledgerly logo' }),
      ),
      el('svg', { cls: 'brand-mark', aria: 'Ledgerly wordmark' }),
      el('div', { id: 'brand-name' }, 'LEDGERLY'),
      el(
        'nav',
        {},
        el('a', {}, 'Features'),
        el('a', {}, 'Pricing'),
        el('a', { bg: true }, 'Sign up'),
      ),
    ),
    el(
      'main',
      {},
      el(
        'section',
        {},
        el('h1', {}, '🚀 Books that close themselves'),
        el(
          'p',
          {},
          'Ledgerly reconciles bank feeds. See https://ledgerly.dev/img/hero.png for more.',
        ),
        el('picture', {}, el('img', { src: '/hero.png' })),
        el('a', { bg: true, w: 180, h: 48, fw: 700 }, 'Start free trial'),
        el('a', { w: 120, h: 40 }, 'Watch a demo'),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Everything your books need'),
        el(
          'div',
          {},
          el('div', {}, el('h3', {}, '⚡ Bank feeds'), el('p', {}, 'Match every transaction.')),
          el('div', {}, el('h3', {}, 'Receipts'), el('p', {}, 'Forward a receipt by email.')),
          el('div', {}, el('h3', {}, 'Close'), el('p', {}, 'Close the month in an afternoon.')),
        ),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Simple pricing'),
        el(
          'div',
          {},
          el(
            'div',
            {},
            el('strong', {}, 'Starter'),
            el('p', {}, '$19/mo'),
            el('p', {}, 'For freelancers.'),
          ),
          el(
            'div',
            {},
            el('strong', {}, 'Team'),
            el('p', {}, '$49/mo'),
            el('p', {}, 'Up to 20 people.'),
          ),
        ),
      ),
      el(
        'section',
        {},
        el(
          'figure',
          {},
          el('blockquote', {}, el('p', {}, '"We closed March in four hours."')),
          el('figcaption', {}, el('cite', {}, 'Maya Ortiz, Northwind')),
        ),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Close your next month in an afternoon'),
        el('a', { bg: true }, 'Start free trial'),
      ),
    ),
    el(
      'footer',
      {},
      el('p', {}, '© 2026 Ledgerly Inc.'),
      el('a', {}, 'Privacy'),
      el('a', {}, 'Terms'),
      el('img', { src: 'badge-logo.png' }),
    ),
  ),
};

describe('outline extraction', () => {
  const outline = extractOutline(SNAP);

  it('keeps real content: name, nav, headings, copy, items, actions', () => {
    expect(outline.name).toBe('Ledgerly');
    expect(outline.nav).toEqual(['Features', 'Pricing']);
    const kinds = outline.sections.map((s) => s.kind);
    expect(kinds).toEqual(['hero', 'features', 'pricing', 'quote', 'cta', 'footer']);
    const hero = outline.sections[0]!;
    expect(hero.heading).toBe('Books that close themselves');
    expect(hero.actions).toEqual([
      { label: 'Start free trial', primary: true },
      { label: 'Watch a demo', primary: false },
    ]);
    expect(outline.sections[1]!.items.map((i) => i.title)).toEqual([
      'Bank feeds',
      'Receipts',
      'Close',
    ]);
    expect(outline.sections[2]!.items[0]).toEqual({
      title: 'Starter',
      body: 'For freelancers.',
      meta: '$19/mo',
    });
    expect(outline.sections[3]!.body[0]).toBe('We closed March in four hours.');
    expect(outline.sections[3]!.items[0]!.title).toBe('Maya Ortiz, Northwind');
    expect(outline.sections[5]!.items.map((i) => i.title)).toEqual(['Privacy', 'Terms']);
  });

  it('strips logos, brand marks and every image URL', () => {
    const json = JSON.stringify(outline);
    expect(json).not.toMatch(/logo|wordmark|LEDGERLY/);
    expect(json).not.toMatch(/\.png|https?:|<img/);
    const html = renderReprint(outline, getBuiltinTaste('stripe')!);
    expect(html.toLowerCase()).not.toContain('logo');
    expect(html).not.toMatch(/<img|\.png|<svg/);
  });

  it('prune drops media and brand nodes', () => {
    expect(prune(el('img', { src: 'a.png' }))).toBeNull();
    expect(prune(el('div', { cls: 'site-logo' }, 'Acme'))).toBeNull();
    expect(prune(el('div', { id: 'BrandBar' }, 'Acme'))).toBeNull();
    expect(prune(el('span', { aria: 'Acme wordmark' }, 'Acme'))).toBeNull();
    expect(prune(el('p', {}, 'Hello'))?.c?.[0]?.x).toBe('Hello');
  });

  it('strips emoji icons from text', () => {
    expect(stripEmoji('🚀 Launch ⚡ fast 🇺🇸')).toBe('Launch fast');
  });

  it('falls back to a name-only hero for empty pages', () => {
    const o = extractOutline({ title: '', siteName: 'Acme', root: { t: 'body' } });
    expect(o.sections).toEqual([
      { kind: 'hero', heading: 'Acme', body: [], items: [], actions: [] },
    ]);
  });
});
