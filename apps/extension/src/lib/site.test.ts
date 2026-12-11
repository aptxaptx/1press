import { describe, expect, it } from 'vitest';
import { parseSite, siteLinks } from './site';

describe('parseSite', () => {
  it('keeps the domain of a public page', () => {
    expect(parseSite('https://stripe.com/pricing?x=1#plans')).toEqual({
      ok: true,
      domain: 'stripe.com',
      url: 'https://stripe.com/pricing?x=1',
    });
  });

  it('drops www, case, ports and a trailing dot', () => {
    const s = parseSite('HTTP://WWW.Linear.App.:8080/');
    expect(s.ok && s.domain).toBe('linear.app');
  });

  it('keeps subdomains other than www', () => {
    const s = parseSite('https://docs.github.com/en');
    expect(s.ok && s.domain).toBe('docs.github.com');
  });

  it('refuses browser, file and extension pages', () => {
    for (const u of [
      'chrome://extensions',
      'file:///Users/me/index.html',
      'chrome-extension://abc/popup.html',
      'about:blank',
      'edge://settings',
      'view-source:https://stripe.com',
    ]) {
      expect(parseSite(u)).toEqual({ ok: false, reason: 'scheme' });
    }
  });

  it('refuses hosts that are not public domains', () => {
    for (const u of [
      'http://localhost:3000',
      'http://127.0.0.1/',
      'http://[::1]/',
      'http://intranet/',
      'https://example.123/',
      'https://user:pw@stripe.com/',
      'https://-bad-.com/',
    ]) {
      expect(parseSite(u)).toEqual({ ok: false, reason: 'host' });
    }
  });

  it('treats empty and junk input calmly', () => {
    expect(parseSite('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseSite(undefined)).toEqual({ ok: false, reason: 'empty' });
    expect(parseSite('not a url')).toEqual({ ok: false, reason: 'host' });
  });

  it('turns unicode hosts into punycode', () => {
    const s = parseSite('https://bücher.de/');
    expect(s.ok && s.domain).toBe('xn--bcher-kva.de');
  });
});

describe('siteLinks', () => {
  it('builds the card, API and save links', () => {
    const links = siteLinks('https://1press.com/', {
      domain: 'stripe.com',
      url: 'https://stripe.com/pricing?a=1&b=2',
    });
    expect(links.card).toBe('https://1press.com/dna/stripe.com');
    expect(links.api).toBe('https://1press.com/api/press/dna/stripe.com');
    expect(links.save).toBe(
      'https://1press.com/submit?url=https%3A%2F%2Fstripe.com%2Fpricing%3Fa%3D1%26b%3D2',
    );
  });
});
