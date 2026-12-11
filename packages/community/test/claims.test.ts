import { describe, expect, it } from 'vitest';
import {
  claimDomain,
  checkDnsProof,
  claimToken,
  domainOf,
  emailMatchesDomain,
  expectedTxtRecord,
  type TxtResolver,
} from '../src/claims';

const resolver =
  (records: Record<string, string[][]>): TxtResolver =>
  async (name) => {
    const r = records[name];
    if (!r) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    return r;
  };

describe('claim proofs', () => {
  it('makes random hex tokens and the TXT value', () => {
    const t = claimToken();
    expect(t).toMatch(/^[a-f0-9]{32}$/);
    expect(claimToken()).not.toBe(t);
    expect(expectedTxtRecord('abc')).toBe('1press-verify=abc');
  });

  it('reads the domain of a URL', () => {
    expect(domainOf('https://www.Linear.app/features?x=1')).toBe('linear.app');
    expect(domainOf('stripe.com')).toBe('stripe.com');
    expect(domainOf('http://localhost:3000')).toBeNull();
    expect(domainOf('https://10.0.0.1')).toBeNull();
    expect(domainOf('')).toBeNull();
    expect(domainOf('not a url')).toBeNull();
  });

  it('matches emails on the domain and its subdomains only', () => {
    expect(emailMatchesDomain('ann@stripe.com', 'stripe.com')).toBe(true);
    expect(emailMatchesDomain('Ann@Design.Stripe.com', 'https://www.stripe.com')).toBe(true);
    expect(emailMatchesDomain('ann@notstripe.com', 'stripe.com')).toBe(false);
    expect(emailMatchesDomain('ann@stripe.com.evil.io', 'stripe.com')).toBe(false);
    expect(emailMatchesDomain('ann@stripe.co', 'stripe.com')).toBe(false);
    expect(emailMatchesDomain('stripe.com', 'stripe.com')).toBe(false);
    expect(emailMatchesDomain('a@b@stripe.com', 'stripe.com')).toBe(false);
  });

  it('finds the token in TXT records, joining split chunks', async () => {
    const token = 'a'.repeat(32);
    const ok = await checkDnsProof(
      'https://linear.app',
      token,
      resolver({ 'linear.app': [['v=spf1 -all'], ['1press-verify=', 'a'.repeat(32)]] }),
    );
    expect(ok.ok).toBe(true);
    expect(ok.records).toContain(`1press-verify=${token}`);
    const sub = await checkDnsProof(
      'linear.app',
      token,
      resolver({ '_1press.linear.app': [[`1press-verify=${token}`]] }),
    );
    expect(sub.ok).toBe(true);
  });

  it('rejects wrong tokens, lookalike records and DNS failures', async () => {
    const token = 'b'.repeat(32);
    expect(
      (
        await checkDnsProof(
          'x.dev',
          token,
          resolver({ 'x.dev': [[`1press-verify=${'c'.repeat(32)}`]] }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (await checkDnsProof('x.dev', token, resolver({ 'x.dev': [[`x1press-verify=${token}`]] })))
        .ok,
    ).toBe(false);
    const failed = await checkDnsProof('x.dev', token, resolver({}));
    expect(failed).toMatchObject({ ok: false, records: [], error: 'ENOTFOUND' });
    expect((await checkDnsProof('localhost', token, resolver({}))).error).toBe('invalid domain');
    expect((await checkDnsProof('x.dev', 'nope', resolver({}))).error).toBe('invalid token');
  });
});

describe('claimDomain', () => {
  it('proves the credit domain when the app lives on it, else the app host', () => {
    expect(claimDomain('https://app.linear.app/inbox', 'https://linear.app')).toBe('linear.app');
    expect(claimDomain('https://www.stripe.com', 'https://stripe.com')).toBe('stripe.com');
    expect(claimDomain('https://app.acme.dev', 'https://evil.dev')).toBe('app.acme.dev');
    expect(claimDomain('https://app.acme.dev', null)).toBe('app.acme.dev');
    expect(claimDomain('not a url', null)).toBeNull();
  });
});
