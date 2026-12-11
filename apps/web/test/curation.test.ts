import { describe, expect, it } from 'vitest';
import { parseSubmissionUrl } from '../lib/curation/validate';

describe('parseSubmissionUrl', () => {
  it('accepts public http(s) sites and adds https when missing', () => {
    expect(parseSubmissionUrl('https://linear.app/pricing')).toBe('https://linear.app/pricing');
    expect(parseSubmissionUrl('linear.app')).toBe('https://linear.app/');
    expect(parseSubmissionUrl(' https://stripe.com/#top ')).toBe('https://stripe.com/');
  });
  it('rejects private, local, credentialed and non-web addresses', () => {
    for (const bad of [
      '',
      'ftp://x.com',
      'javascript:alert(1)',
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://10.0.0.1/admin',
      'http://[::1]/',
      'https://intranet',
      'https://printer.local',
      'https://user:pass@site.com',
      `https://${'a'.repeat(600)}.com`,
    ])
      expect(parseSubmissionUrl(bad), bad).toBeNull();
  });
});
