import { describe, expect, it } from 'vitest';
import { RobotsCache, groupFor, isAllowed, parseRobots } from '../src/net/robots';

const UA = '1pressExplorer/0.1 (+https://1press.com/about)';

describe('parseRobots', () => {
  it('groups consecutive user-agent lines and collects sitemaps and crawl-delay', () => {
    const r = parseRobots(`# comment
User-agent: Googlebot
User-agent: Bingbot
Disallow: /private

User-agent: *
Crawl-delay: 5
Disallow: /admin # trailing comment
Sitemap: https://example.com/sitemap.xml
`);
    expect(r.groups).toHaveLength(2);
    expect(r.groups[0]?.agents).toEqual(['googlebot', 'bingbot']);
    expect(r.groups[1]?.crawlDelay).toBe(5);
    expect(r.groups[1]?.rules).toEqual([{ allow: false, pattern: '/admin' }]);
    expect(r.sitemaps).toEqual(['https://example.com/sitemap.xml']);
  });

  it('handles CRLF and ignores empty disallow', () => {
    const r = parseRobots('User-agent: *\r\nDisallow:\r\n');
    expect(r.groups[0]?.rules).toEqual([]);
  });
});

describe('isAllowed', () => {
  it('allows everything with no robots or empty rules', () => {
    expect(isAllowed('', UA, '/anything')).toBe(true);
    expect(isAllowed('User-agent: *\nDisallow:', UA, '/x')).toBe(true);
  });

  it('applies the star group when our agent is not named', () => {
    const txt = 'User-agent: *\nDisallow: /admin\n';
    expect(isAllowed(txt, UA, '/admin/users')).toBe(false);
    expect(isAllowed(txt, UA, '/pricing')).toBe(true);
  });

  it('prefers our own group over the star group, case-insensitive', () => {
    const txt = 'User-agent: *\nDisallow: /\n\nUser-agent: 1PressExplorer\nDisallow: /secret\n';
    expect(isAllowed(txt, UA, '/pricing')).toBe(true);
    expect(isAllowed(txt, UA, '/secret')).toBe(false);
  });

  it('merges multiple groups for our agent', () => {
    const txt =
      'User-agent: 1pressexplorer\nDisallow: /a\n\nUser-agent: 1pressexplorer\nDisallow: /b\n';
    expect(isAllowed(txt, UA, '/a')).toBe(false);
    expect(isAllowed(txt, UA, '/b')).toBe(false);
    expect(isAllowed(txt, UA, '/c')).toBe(true);
  });

  it('uses the longest match, and Allow wins ties', () => {
    const txt =
      'User-agent: *\nDisallow: /docs\nAllow: /docs/public\nAllow: /page\nDisallow: /page\n';
    expect(isAllowed(txt, UA, '/docs/internal')).toBe(false);
    expect(isAllowed(txt, UA, '/docs/public/intro')).toBe(true);
    expect(isAllowed(txt, UA, '/page')).toBe(true);
  });

  it('supports * and $ wildcards', () => {
    const txt = 'User-agent: *\nDisallow: /*.pdf$\nDisallow: /search*q=\nDisallow: /*/edit\n';
    expect(isAllowed(txt, UA, '/files/report.pdf')).toBe(false);
    expect(isAllowed(txt, UA, '/files/report.pdf?x=1')).toBe(true);
    expect(isAllowed(txt, UA, '/search?q=pricing')).toBe(false);
    expect(isAllowed(txt, UA, '/search')).toBe(true);
    expect(isAllowed(txt, UA, '/posts/1/edit')).toBe(false);
  });

  it('treats regex characters literally', () => {
    const txt = 'User-agent: *\nDisallow: /a+b(c)\n';
    expect(isAllowed(txt, UA, '/a+b(c)/x')).toBe(false);
    expect(isAllowed(txt, UA, '/aab')).toBe(true);
  });

  it('always allows /robots.txt', () => {
    expect(isAllowed('User-agent: *\nDisallow: /', UA, '/robots.txt')).toBe(true);
  });

  it('reports crawl delay for the chosen group', () => {
    const r = parseRobots(
      'User-agent: *\nCrawl-delay: 3\n\nUser-agent: 1pressExplorer\nCrawl-delay: 10\nDisallow: /x\n',
    );
    expect(groupFor(r, UA).crawlDelay).toBe(10);
  });
});

describe('RobotsCache', () => {
  it('fetches once per origin within 24h and refetches after', async () => {
    let now = 0;
    const calls: string[] = [];
    const cache = new RobotsCache(
      async (url) => {
        calls.push(url);
        return {
          status: 200,
          body: 'User-agent: *\nDisallow: /private\nSitemap: https://a.com/s.xml',
        };
      },
      () => now,
    );
    expect(await cache.isAllowed('https://a.com/private/x')).toBe(false);
    expect(await cache.isAllowed('https://a.com/ok')).toBe(true);
    expect(await cache.sitemaps('https://a.com/')).toEqual(['https://a.com/s.xml']);
    expect(calls).toEqual(['https://a.com/robots.txt']);
    now += 25 * 60 * 60 * 1000;
    await cache.isAllowed('https://a.com/ok');
    expect(calls).toHaveLength(2);
  });

  it('treats 4xx as allow-all and 5xx or network errors as disallow-all', async () => {
    const byHost: Record<string, () => Promise<{ status: number; body: string }>> = {
      'https://four.com/robots.txt': async () => ({ status: 404, body: '' }),
      'https://five.com/robots.txt': async () => ({ status: 503, body: '' }),
      'https://down.com/robots.txt': async () => {
        throw new Error('ECONNRESET');
      },
    };
    const cache = new RobotsCache((url) => byHost[url]!());
    expect(await cache.isAllowed('https://four.com/x')).toBe(true);
    expect(await cache.isAllowed('https://five.com/x')).toBe(false);
    expect(await cache.isAllowed('https://down.com/x')).toBe(false);
  });
});
