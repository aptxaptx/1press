import { describe, expect, it } from 'vitest';
import {
  checkUrl,
  checkUrlShape,
  isBlockedAddress,
  normalizeHost,
  type Resolver,
} from '../src/net/url-guard';

const resolveTo =
  (map: Record<string, string[]>): Resolver =>
  async (host) => {
    const r = map[host];
    if (!r) throw new Error('ENOTFOUND');
    return r;
  };

describe('isBlockedAddress', () => {
  it.each([
    '127.0.0.1',
    '127.255.0.1',
    '10.0.0.1',
    '172.16.5.4',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '0.1.2.3',
    '224.0.0.1',
    '255.255.255.255',
    '192.0.2.10',
    '198.18.0.1',
    '240.0.0.1',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    'fc00::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '::ffff:169.254.169.254',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    '2001:db8::1',
    '[::1]',
    'fe80::1%en0',
    'not-an-ip',
  ])('blocks %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '93.184.216.34',
    '2606:4700:4700::1111',
    '2a00:1450:4001:80b::200e',
    '::ffff:8.8.8.8',
  ])('allows public %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });
});

describe('normalizeHost', () => {
  it('strips brackets and trailing dots and lowercases', () => {
    expect(normalizeHost('[::1]')).toBe('::1');
    expect(normalizeHost('Metadata.Google.Internal.')).toBe('metadata.google.internal');
  });
});

describe('checkUrlShape', () => {
  it.each([
    ['ftp://example.com/', /scheme ftp/],
    ['file:///etc/passwd', /scheme file/],
    ['javascript:alert(1)', /scheme javascript/],
    ['gopher://example.com/', /scheme gopher/],
    ['http://user:pass@example.com/', /credentials/],
    ['http://example.com:22/', /port 22/],
    ['https://example.com:6379/', /port 6379/],
    ['http://localhost/', /internal/],
    ['http://app.localhost/', /internal/],
    ['http://metadata.google.internal/computeMetadata/v1/', /internal/],
    ['http://metadata.google.internal./', /internal/],
    ['http://printer.local/', /internal/],
    ['http://intranet/', /single-label/],
    ['not a url', /invalid URL/],
  ])('refuses %s', (url, reason) => {
    const r = checkUrlShape(url);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(reason);
  });

  it.each([
    'https://example.com/',
    'http://example.com:8080/a',
    'https://example.com:8443/',
    'https://example.com:443/',
  ])('accepts %s', (url) => {
    expect(checkUrlShape(url).ok).toBe(true);
  });

  it('honours the test port allowance', () => {
    expect(checkUrlShape('http://example.com:5173/', { allowPorts: [5173] }).ok).toBe(true);
  });
});

describe('checkUrl', () => {
  const resolve = resolveTo({
    'example.com': ['93.184.216.34'],
    'rebind.example': ['93.184.216.34', '10.0.0.5'],
    'v6.example': ['2606:4700:4700::1111'],
    'mapped.example': ['::ffff:127.0.0.1'],
    'internal.example': ['192.168.0.10'],
  });

  it('accepts a public host and returns its addresses', async () => {
    const r = await checkUrl('https://example.com/pricing', { resolve });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.addresses).toEqual(['93.184.216.34']);
      expect(r.url.pathname).toBe('/pricing');
    }
  });

  it('accepts public IPv6', async () => {
    expect((await checkUrl('https://v6.example/', { resolve })).ok).toBe(true);
    expect((await checkUrl('https://[2606:4700:4700::1111]/', { resolve })).ok).toBe(true);
  });

  it('refuses a host where any resolved address is private', async () => {
    const r = await checkUrl('https://rebind.example/', { resolve });
    expect(r).toEqual({ ok: false, reason: expect.stringMatching(/10\.0\.0\.5.*private/) });
  });

  it('refuses hosts resolving to private, mapped or unresolvable addresses', async () => {
    expect((await checkUrl('https://internal.example/', { resolve })).ok).toBe(false);
    expect((await checkUrl('https://mapped.example/', { resolve })).ok).toBe(false);
    const r = await checkUrl('https://nope.example/', { resolve });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/did not resolve/);
  });

  it.each([
    'http://2130706433/', // decimal 127.0.0.1
    'http://017700000001/', // octal
    'http://0x7f000001/', // hex
    'http://0x7f.1/', // mixed
    'http://127.1/', // short form
    'http://0/', // 0.0.0.0
    'http://3232235777/', // 192.168.1.1
    'http://0xa9fea9fe/', // 169.254.169.254
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:a9fe:a9fe]/',
    'http://[fd00::1]/',
    'http://[fe80::1]/',
    'http://[::]/',
  ])('refuses IP literal trick %s without DNS', async (url) => {
    const r = await checkUrl(url, {
      resolve: () => Promise.reject(new Error('DNS must not be used')),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/private or reserved/);
  });

  it('allows listed addresses only when allow-listed (tests)', async () => {
    expect((await checkUrl('http://127.0.0.1:8080/')).ok).toBe(false);
    expect((await checkUrl('http://127.0.0.1:8080/', { allowAddresses: ['127.0.0.1'] })).ok).toBe(
      true,
    );
  });
});
