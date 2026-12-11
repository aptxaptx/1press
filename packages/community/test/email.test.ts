import { describe, expect, it } from 'vitest';
import { escapeHtml } from '../src/email/layout';
import {
  EMAIL_TEMPLATE_KINDS,
  renderEmail,
  type EmailDataMap,
  type EmailKind,
} from '../src/email/templates';

const opts = {
  origin: 'https://1press.com',
  unsubscribeUrl: 'https://1press.com/unsubscribe?t=abc.def',
};

const samples: { [K in EmailKind]: EmailDataMap[K] } = {
  weekly: {
    issueNumber: 12,
    title: 'How Linear makes settings feel calm',
    slug: 'linear-settings',
    appName: 'Linear',
    excerpt:
      'Linear keeps settings quiet: one column, muted labels, and a single accent for the action that matters. The result reads in seconds.',
    authorName: 'Dennis',
  },
  welcome: { name: 'Ada' },
  first_pull: { name: 'Ada', itemTitle: 'Stripe pricing page' },
  pull_milestone: { milestone: 1000, itemTitle: 'Calm settings' },
  new_follower: { followerName: 'Grace Hopper', followerHandle: 'grace' },
  comment: {
    authorHandle: 'grace',
    itemTitle: 'Calm settings',
    itemType: 'pattern',
    slug: 'calm-settings',
  },
  creator_approved: { name: 'Ada' },
  featured: { itemTitle: 'Calm settings', itemType: 'pattern', slug: 'calm-settings' },
  claim_approved: { domain: 'linear.app' },
  pattern_review: {
    decision: 'changes',
    itemTitle: 'Calm settings',
    patternId: '7d0c2a5e-6f1b-4c2e-9a77-0c1f6d1b2a3c',
    reason: 'Crop to the settings panel so the toggles read at thumbnail size.',
  },
  benchmark: { month: 'November 2026', winRate: 0.68, briefs: 20, topModel: 'Claude' },
};

function links(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => m[1] ?? '');
}

function textUrls(text: string): string[] {
  return text.match(/https?:\/\/\S+/g) ?? [];
}

describe('emails', () => {
  for (const kind of EMAIL_TEMPLATE_KINDS) {
    describe(kind, () => {
      const email = renderEmail(kind, samples[kind] as never, opts);

      it('has exactly one primary link and one unsubscribe link', () => {
        const hrefs = links(email.html);
        expect(hrefs).toHaveLength(2);
        const unsub = hrefs.filter((h) => h.includes('/unsubscribe'));
        const primary = hrefs.filter((h) => !h.includes('/unsubscribe'));
        expect(unsub).toHaveLength(1);
        expect(primary).toHaveLength(1);
        expect(primary[0]).toMatch(/^https:\/\/1press\.com\//);
        expect(email.headers['List-Unsubscribe']).toBe(`<${opts.unsubscribeUrl}>`);
      });

      it('has a plain-text version with the same two links', () => {
        const urls = textUrls(email.text);
        expect(urls).toHaveLength(2);
        expect(urls.filter((u) => u.includes('/unsubscribe'))).toHaveLength(1);
        expect(email.text).not.toMatch(/<[a-z]/i);
      });

      it('uses the 1press look, plain words and no emoji', () => {
        expect(email.html).toContain('#f3f2fa');
        expect(email.html).toContain('#5b45e0');
        expect(email.html).toContain('Georgia');
        expect(email.html).toContain('role="presentation"');
        expect(email.subject).not.toMatch(/[\n!]/);
        expect(email.html + email.text).not.toMatch(/\p{Extended_Pictographic}/u);
      });

      it('matches the snapshot', () => {
        expect(email).toMatchSnapshot();
      });
    });
  }

  it('links each kind to the right page', () => {
    const primary = (k: EmailKind) =>
      links(renderEmail(k, samples[k] as never, opts).html).find((h) => !h.includes('unsubscribe'));
    expect(primary('weekly')).toBe('https://1press.com/weekly/linear-settings');
    expect(primary('welcome')).toBe('https://1press.com/docs/mcp');
    expect(primary('new_follower')).toBe('https://1press.com/@grace');
    expect(primary('featured')).toBe('https://1press.com/p/calm-settings');
    expect(primary('benchmark')).toBe('https://1press.com/benchmark');
    expect(primary('pull_milestone')).toBe('https://1press.com/studio');
    expect(primary('pattern_review')).toBe(
      'https://1press.com/studio/7d0c2a5e-6f1b-4c2e-9a77-0c1f6d1b2a3c',
    );
  });

  it('escapes dynamic values', () => {
    const email = renderEmail(
      'weekly',
      {
        issueNumber: 1,
        title: '<script>alert("x")</script>',
        slug: 'a"><img src=x>',
        appName: 'A & B',
        excerpt: '<b>bold</b>',
      },
      opts,
    );
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<b>');
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).toContain('A &amp; B');
    expect(links(email.html)[0]).toBe('https://1press.com/weekly/a%22%3E%3Cimg%20src%3Dx%3E');
    expect(escapeHtml(`"'<>&`)).toBe('&quot;&#39;&lt;&gt;&amp;');
  });

  it('keeps subjects on one line', () => {
    const email = renderEmail('featured', { itemTitle: 'A\nBcc: x@y.z', slug: 's' }, opts);
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it('rejects unsafe origins and unsubscribe links', () => {
    expect(() => renderEmail('welcome', {}, { ...opts, origin: 'javascript:alert(1)' })).toThrow();
    expect(() => renderEmail('welcome', {}, { ...opts, unsubscribeUrl: '/unsubscribe' })).toThrow();
  });

  it('accepts an origin with a trailing slash', () => {
    const email = renderEmail('welcome', {}, { ...opts, origin: 'https://staging.1press.com/' });
    expect(links(email.html)[0]).toBe('https://staging.1press.com/docs/mcp');
  });
});
