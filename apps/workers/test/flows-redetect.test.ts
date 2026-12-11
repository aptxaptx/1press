import { describe, expect, it } from 'vitest';
import { taxonomyLeaves } from '@1press/db/taxonomy';
import { FLOW_TEMPLATES } from '../src/flows/detect';
import { extractLinks, flowSlug, planAppFlows } from '../src/flows/redetect';

describe('flow templates', () => {
  it('use only flow types from the taxonomy', () => {
    const types = new Set(taxonomyLeaves('flow_type').map((t) => t.slug));
    for (const t of FLOW_TEMPLATES) expect(types, t.name).toContain(t.flowType);
  });
  it('have unique names', () => {
    expect(new Set(FLOW_TEMPLATES.map((t) => t.name)).size).toBe(FLOW_TEMPLATES.length);
  });
});

describe('extractLinks', () => {
  it('resolves relative links, drops hashes, queries, mailto and duplicates', () => {
    const html = `<a href="/pricing?x=1#top">P</a><A class=x HREF='/docs/'>D</A>
      <a href=/about>A</a><a href="mailto:a@b.c">M</a><a href="#main">S</a>
      <a href="https://other.com/a">O</a><a href="/pricing">again</a><a href="javascript:void(0)">J</a>`;
    expect(extractLinks(html, 'https://acme.com/')).toEqual([
      'https://acme.com/pricing',
      'https://acme.com/docs',
      'https://acme.com/about',
      'https://other.com/a',
    ]);
  });
});

describe('planAppFlows', () => {
  const p = (path: string, type: string, links: string[]) => ({
    screenId: `id${path}`,
    pageUrl: `https://acme.com${path}`,
    screenType: type,
    imageUrl: '',
    links: links.map((l) => `https://acme.com${l}`.replace(/\/$/, '')),
  });
  it('maps detected flows to screen ids in order', () => {
    const flows = planAppFlows([
      p('/', 'home', ['/about', '/security', '/enterprise']),
      p('/about', 'about', ['/careers']),
      p('/careers', 'careers', []),
      p('/enterprise', 'enterprise', ['/security']),
      p('/security', 'security', []),
    ]);
    const names = flows.map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(['Meet the company', 'Enterprise review']));
    const company = flows.find((f) => f.name === 'Meet the company')!;
    expect(company.screenIds).toEqual(['id/', 'id/about', 'id/careers']);
    expect(company.flowType).toBe('product-tour');
  });
  it('builds stable slugs', () => {
    expect(flowSlug('acme', { flowType: 'sign-up', name: 'Pricing to sign up' })).toBe(
      'acme-sign-up-pricing-to-sign-up',
    );
  });
});

describe('flowPageType and fallbacks', () => {
  it('treats the site root and locale roots as home', async () => {
    const { flowPageType } = await import('../src/flows/detect');
    expect(flowPageType('https://stripe.com', 'other')).toBe('home');
    expect(flowPageType('https://stripe.com/en-gb/', 'pricing')).toBe('home');
    expect(flowPageType('https://stripe.com/pricing', 'pricing')).toBe('pricing');
    expect(flowPageType('https://stripe.com/docs', null)).toBe('other');
  });
  it('adds a 2-step fallback only when the type has no flow yet', async () => {
    const { detectFlows } = await import('../src/flows/detect');
    const g = (links: Record<string, string[]>, types: Record<string, string>) =>
      Object.keys(types).map((k) => ({
        url: `https://a.co${k}`,
        pageType: types[k]!,
        links: (links[k] ?? []).map((l) => `https://a.co${l}`),
      }));
    const short = detectFlows(g({ '/': ['/signup'] }, { '/': 'home', '/signup': 'sign-up' }), {
      maxFlows: 5,
    });
    expect(short.map((f) => f.name)).toEqual(['Home to sign up']);
    const full = detectFlows(
      g(
        { '/': ['/pricing', '/signup'], '/pricing': ['/signup'] },
        { '/': 'home', '/pricing': 'pricing', '/signup': 'sign-up' },
      ),
      { maxFlows: 5 },
    );
    expect(full.map((f) => f.name)).toEqual(['Pricing to sign up']);
  });
});
