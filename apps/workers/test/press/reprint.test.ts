import { describe, expect, it } from 'vitest';
import { BUILTIN_TASTES, getBuiltinTaste } from '@1press/taste/press/index';
import type { PressOutline } from '@1press/taste/press/index';
import { escapeHtml, renderReprint, reprintLabel, sanitizeHtml } from '../../src/press/reprint';

const OUTLINE: PressOutline = {
  name: 'Ledgerly',
  nav: ['Features', 'Pricing'],
  sections: [
    {
      kind: 'hero',
      heading: 'Books that close themselves',
      body: ['Reconciles bank feeds for teams of 2 to 50.'],
      items: [],
      actions: [
        { label: 'Start free trial', primary: true },
        { label: 'Watch a demo', primary: false },
      ],
    },
    {
      kind: 'features',
      heading: 'Everything your books need',
      body: [],
      items: [
        { title: 'Bank feeds', body: 'Match every transaction.' },
        { title: 'Receipts', body: 'Forward by email.' },
      ],
      actions: [],
    },
    {
      kind: 'pricing',
      heading: 'Simple pricing',
      body: [],
      items: [
        { title: 'Starter', body: 'For freelancers.', meta: '$19/mo' },
        { title: 'Team', body: 'Up to 20.', meta: '$49/mo' },
      ],
      actions: [],
    },
    {
      kind: 'list',
      heading: 'What you get',
      body: [],
      items: [
        { title: 'Audit trail', body: '' },
        { title: 'Roles', body: '' },
        { title: 'Exports', body: '' },
      ],
      actions: [],
    },
    {
      kind: 'quote',
      heading: null,
      body: ['We closed March in four hours.'],
      items: [{ title: 'Maya Ortiz', body: '' }],
      actions: [],
    },
    { kind: 'content', heading: 'Security', body: ['SOC 2 Type II.'], items: [], actions: [] },
    {
      kind: 'cta',
      heading: 'Close your next month',
      body: [],
      items: [],
      actions: [{ label: 'Start free trial', primary: true }],
    },
    {
      kind: 'footer',
      heading: null,
      body: ['© 2026 Ledgerly Inc.'],
      items: [{ title: 'Privacy', body: '' }],
      actions: [],
    },
  ],
};

describe('template reprint', () => {
  it('matches the snapshot for the Stripe-inspired taste', async () => {
    const html = renderReprint(OUTLINE, getBuiltinTaste('stripe')!);
    await expect(html).toMatchFileSnapshot('./__snapshots__/reprint-stripe.html');
  });

  it('renders every taste with its own tokens, label and no active or external content', () => {
    for (const taste of BUILTIN_TASTES) {
      const html = renderReprint(OUTLINE, taste);
      const pal = taste.tokens.color[taste.tokens.scheme];
      expect(html).toContain(`--accent: ${pal.accent}`);
      expect(html).toContain(`color-scheme: ${taste.tokens.scheme}`);
      expect(html).toContain(escapeHtml(reprintLabel(taste)));
      expect(html).toContain('Not affiliated. Pressed on 1press.com');
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/(src|href)="https?:/i);
      expect(html).not.toMatch(/url\(/i);
      expect(html).not.toMatch(/<img|<svg/i);
      for (const text of [
        'Books that close themselves',
        '$19/mo',
        'We closed March in four hours.',
        'Audit trail',
        'SOC 2 Type II.',
      ]) {
        expect(html).toContain(escapeHtml(text));
      }
    }
  });

  it('has exactly one primary action above the fold and one in the closing call to action', () => {
    const html = renderReprint(OUTLINE, getBuiltinTaste('linear')!);
    expect(html.match(/class="btn primary"/g)?.length).toBe(2);
    expect(html.indexOf('btn primary')).toBeLessThan(html.indexOf('Everything your books need'));
  });

  it('escapes all page text', () => {
    const evil: PressOutline = {
      name: '<script>alert(1)</script>',
      nav: ['"><img src=x onerror=alert(1)>'],
      sections: [
        {
          kind: 'hero',
          heading: '</style><script>x()</script>',
          body: ["It's & <b>"],
          items: [],
          actions: [{ label: '<a href="javascript:1">', primary: true }],
        },
      ],
    };
    const html = renderReprint(evil, getBuiltinTaste('arc')!);
    expect(html).not.toMatch(/<script|<img|<b>|<\/style><script/);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('It&#39;s &amp; &lt;b&gt;');
  });
});

describe('sanitizeHtml (model-written reprints)', () => {
  it('strips scripts, handlers, media, external URLs and imports', () => {
    const dirty = `<html><head><link rel="stylesheet" href="https://evil/x.css"><style>@import url("https://evil/f.css"); .a{background:url(https://evil/i.png)}</style><script src="https://evil/x.js"></script></head>
<body onload="steal()"><a href="https://evil/" onclick="x()">Go</a><a href="#top">Top</a><img src="https://evil/logo.png"><svg><path d="M0"/></svg><iframe src="https://evil"></iframe><form action="https://evil/post"><button>Send</button></form><a href="javascript:alert(1)">x</a><script>alert(1)</script></body></html>`;
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toMatch(
      /<script|onload|onclick|<img|<svg|<iframe|<link|@import|javascript:|https?:\/\//i,
    );
    expect(clean).toContain('href="#top"');
    expect(clean).toContain('<button>Send</button>');
  });
});
