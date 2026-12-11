import { afterEach, describe, expect, it } from 'vitest';
import {
  assertSafeUrl,
  createRequestGuard,
  isBlockedIp,
  parsePressUrl,
  UnsafeUrlError,
  type Lookup,
} from '../../src/press/safe-url';

const resolveTo =
  (...addrs: string[]): Lookup =>
  async () =>
    addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));

const reason = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (err) {
    return err instanceof UnsafeUrlError ? err.reason : `other:${String(err)}`;
  }
};

describe('safe-url', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('blocks private, loopback, link-local, CGNAT, multicast and metadata IPv4', () => {
    for (const ip of [
      '10.1.2.3',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '127.0.0.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '255.255.255.255',
      '198.18.0.1',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '100.128.0.1', '93.184.216.34']) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });

  it('blocks IPv6 loopback, unique local, link-local, mapped and NAT64 private addresses', () => {
    for (const ip of [
      '::1',
      '::',
      'fd00:ec2::254',
      'fc00::1',
      'fe80::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.1',
      '64:ff9b::a9fe:a9fe',
      '2002:c0a8:0101::1',
      '2001:db8::1',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    expect(isBlockedIp('2606:4700:4700::1111')).toBe(false);
    expect(isBlockedIp('::ffff:8.8.8.8')).toBe(false);
  });

  it('rejects file:, credentials, odd ports and local names', async () => {
    expect(await reason(assertSafeUrl('file:///etc/passwd'))).toBe('protocol');
    expect(await reason(assertSafeUrl('javascript:alert(1)'))).toBe('protocol');
    expect(await reason(assertSafeUrl('https://user:pw@example.com/'))).toBe('credentials');
    expect(
      await reason(assertSafeUrl('https://example.com:8443/', resolveTo('93.184.216.34'))),
    ).toBe('port');
    expect(await reason(assertSafeUrl('http://localhost/'))).toBe('private_host');
    expect(await reason(assertSafeUrl('http://metadata.google.internal/'))).toBe('private_host');
    expect(await reason(assertSafeUrl('http://169.254.169.254/latest/meta-data'))).toBe(
      'private_ip',
    );
    expect(await reason(assertSafeUrl('http://[::1]/'))).toBe('private_ip');
    expect(await reason(assertSafeUrl('http://2130706433/'))).toBe('private_ip');
    expect(await reason(assertSafeUrl('not a url'))).toBe('invalid');
  });

  it('blocks hosts that resolve to private addresses, even when one of several does', async () => {
    expect(await reason(assertSafeUrl('https://evil.example/', resolveTo('10.0.0.5')))).toBe(
      'private_ip',
    );
    expect(
      await reason(assertSafeUrl('https://evil.example/', resolveTo('93.184.216.34', '::1'))),
    ).toBe('private_ip');
  });

  it('allows public sites on default ports', async () => {
    const u = await assertSafeUrl('https://Example.com/pricing?x=1', resolveTo('93.184.216.34'));
    expect(u.hostname).toBe('example.com');
    expect(await reason(assertSafeUrl('http://example.com:80/', resolveTo('93.184.216.34')))).toBe(
      'ok',
    );
    expect(
      await reason(assertSafeUrl('https://example.com:443/', resolveTo('93.184.216.34'))),
    ).toBe('ok');
  });

  it('PRESS_ALLOW_HOSTS allows listed hosts and any port, except in production', async () => {
    process.env.PRESS_ALLOW_HOSTS = '127.0.0.1,localhost';
    process.env.NODE_ENV = 'test';
    expect(parsePressUrl('http://127.0.0.1:5173/').port).toBe('5173');
    expect(await reason(assertSafeUrl('http://localhost:3000/'))).toBe('ok');
    expect(await reason(assertSafeUrl('http://10.0.0.1/'))).toBe('private_ip');
    process.env.NODE_ENV = 'production';
    expect(await reason(assertSafeUrl('http://127.0.0.1:5173/'))).toBe('port');
    expect(await reason(assertSafeUrl('http://127.0.0.1/'))).toBe('private_ip');
  });

  it('request guard re-checks each in-page request host', async () => {
    const guard = createRequestGuard(async (host) =>
      host === 'cdn.example'
        ? [{ address: '93.184.216.34', family: 4 }]
        : [{ address: '10.0.0.9', family: 4 }],
    );
    expect(await guard('https://cdn.example/app.css')).toBe(true);
    expect(await guard('https://internal.example/secret')).toBe(false);
    expect(await guard('http://169.254.169.254/latest')).toBe(false);
    expect(await guard('data:image/png;base64,AAAA')).toBe(true);
  });
});
