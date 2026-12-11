import { describe, expect, it } from 'vitest';
import {
  classifyPath,
  collectSitemapUrls,
  parseSitemap,
  planPages,
  stripLocale,
  templateKey,
} from '../src/discover/site-map';

const SITEMAP = `<?xml version="1.0"?><urlset>
<url><loc>https://acme.com/</loc></url><url><loc>https://acme.com/pricing</loc></url>
<url><loc>https://acme.com/de/pricing</loc></url><url><loc>https://acme.com/blog</loc></url>
<url><loc>https://acme.com/blog/one</loc></url><url><loc>https://acme.com/blog/two</loc></url>
<url><loc>https://acme.com/legal/terms</loc></url><url><loc>https://acme.com/careers</loc></url>
<url><loc>https://acme.com/changelog</loc></url><url><loc>https://acme.com/logo.png</loc></url>
<url><loc>https://other.com/pricing</loc></url><url><loc>https://acme.com/customers?x=1&amp;y=2</loc></url>
</urlset>`;
const INDEX = `<sitemapindex><sitemap><loc>https://acme.com/sitemap-posts.xml</loc></sitemap><sitemap><loc>https://acme.com/sitemap-pages.xml</loc></sitemap></sitemapindex>`;

describe('site mapper', () => {
  it('classifies paths, ignoring locale prefixes', () => {
    expect(classifyPath('https://acme.com/')).toBe('home');
    expect(classifyPath('https://acme.com/en-us/pricing/')).toBe('pricing');
    expect(classifyPath('https://acme.com/login')).toBe('sign-in');
    expect(classifyPath('https://acme.com/register/free')).toBe('sign-up');
    expect(classifyPath('https://acme.com/blog/hello-world')).toBe('blog-post');
    expect(classifyPath('https://acme.com/ai')).toBe('other');
    expect(stripLocale('/de/pricing')).toBe('/pricing');
    expect(stripLocale('/ai/agents')).toBe('/ai/agents');
  });
  it('parses urlsets and sitemap indexes', () => {
    expect(parseSitemap(SITEMAP).urls).toContain('https://acme.com/customers?x=1&y=2');
    expect(parseSitemap(INDEX).sitemaps).toHaveLength(2);
  });
  it('groups templates', () => {
    expect(templateKey('https://www.acme.com/blog/one')).toBe(
      templateKey('https://acme.com/blog/two'),
    );
    expect(templateKey('https://acme.com/blog')).not.toBe(templateKey('https://acme.com/blog/one'));
  });
  it('plans a capped, deduped, prioritized page list', () => {
    const plan = planPages({
      appUrl: 'https://acme.com',
      navLinks: [
        { href: '/features', inNav: true },
        { href: '/signup', inNav: true },
        { href: 'https://twitter.com/acme', inNav: false },
      ],
      sitemapUrls: parseSitemap(SITEMAP).urls,
      allowed: (u) => !u.endsWith('/changelog'),
      cap: 6,
    });
    const paths = plan.map((p) => new URL(p.url).pathname);
    expect(paths[0]).toBe('/');
    expect(paths[1]).toBe('/pricing');
    expect(paths).toContain('/signup');
    expect(paths).not.toContain('/de/pricing');
    expect(paths).not.toContain('/legal/terms');
    expect(paths).not.toContain('/changelog');
    expect(paths).not.toContain('/logo.png');
    expect(paths.filter((p) => p.startsWith('/blog/')).length).toBeLessThanOrEqual(1);
    expect(plan.length).toBeLessThanOrEqual(6);
  });
  it('lets real navigation links win page-type slots over guessed seed paths', () => {
    const plan = planPages({
      appUrl: 'https://acme.com',
      seedPaths: ['/pricing', '/features'],
      navLinks: [
        { href: '/plans', inNav: true },
        { href: '/product/tour', inNav: true },
      ],
      cap: 10,
    });
    const paths = plan.map((p) => new URL(p.url).pathname);
    expect(paths).toContain('/plans');
    expect(paths).not.toContain('/pricing');
    expect(paths).toContain('/product/tour');
  });
  it('ranks guessed paths after real links, but keeps them when the home page has no links', () => {
    const seeds = ['/pricing', '/features', '/signup', '/login', '/enterprise'];
    const withLinks = planPages({
      appUrl: 'https://acme.com',
      seedPaths: seeds,
      navLinks: [
        { href: '/news', inNav: true },
        { href: '/research', inNav: true },
      ],
      cap: 3,
    }).map((p) => new URL(p.url).pathname);
    expect(withLinks).toEqual(['/', '/news', '/research']);
    const bare = planPages({ appUrl: 'https://acme.com', seedPaths: seeds, cap: 3 });
    expect(bare.map((p) => new URL(p.url).pathname)).toEqual(['/', '/pricing', '/signup']);
  });
  it('follows sitemap indexes within limits, pages before posts', async () => {
    const files: Record<string, string> = {
      'https://acme.com/sitemap.xml': INDEX,
      'https://acme.com/sitemap-pages.xml': SITEMAP,
      'https://acme.com/sitemap-posts.xml':
        '<urlset><url><loc>https://acme.com/blog/x</loc></url></urlset>',
    };
    const order: string[] = [];
    const urls = await collectSitemapUrls(
      'https://acme.com',
      async (u) => (order.push(u), files[u] ?? ''),
    );
    expect(order[1]).toBe('https://acme.com/sitemap-pages.xml');
    expect(urls).toContain('https://acme.com/pricing');
    expect(urls).toContain('https://acme.com/blog/x');
  });
});
