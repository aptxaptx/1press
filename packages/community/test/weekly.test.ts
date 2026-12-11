import { describe, expect, it } from 'vitest';
import { verifyUnsubscribe } from '../src/notifications';
import {
  issueNumberFromParam,
  isWeeklyRecipient,
  renderWeekly,
  slugify,
  weeklySlug,
} from '../src/weekly';

const ISSUE = {
  id: '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e',
  number: 3,
  slug: '3-linear-settings',
  title: 'Linear settings',
  body: 'Settings that read like a list.\n\n## Why\n\nOne column.',
  summary: null,
  appName: 'Linear',
  authorName: 'Dennis',
};

describe('weekly slugs', () => {
  it('puts the number first and keeps it url-safe', () => {
    expect(weeklySlug(12, 'Why Arc’s sidebar works!')).toBe('12-why-arc-s-sidebar-works');
    expect(weeklySlug(4, 'Café crème')).toBe('4-cafe-creme');
    expect(weeklySlug(5, '!!!')).toBe('5');
    expect(slugify('a'.repeat(80), 10)).toBe('aaaaaaaaaa');
  });

  it('finds the issue number in either url form', () => {
    expect(issueNumberFromParam('12-why-arc')).toBe(12);
    expect(issueNumberFromParam('12')).toBe(12);
    expect(issueNumberFromParam('why-12')).toBeNull();
    expect(issueNumberFromParam('12;drop')).toBeNull();
  });
});

describe('weekly recipients', () => {
  const base = { email: 'sam@example.com', emailOptIn: true, unsubscribed: [] as string[] };
  it('sends to members who kept email on', () => {
    expect(isWeeklyRecipient(base)).toBe(true);
    expect(isWeeklyRecipient({ ...base, unsubscribed: ['comment'] })).toBe(true);
  });
  it('skips opted-out, unsubscribed and email-less members', () => {
    expect(isWeeklyRecipient({ ...base, emailOptIn: false })).toBe(false);
    expect(isWeeklyRecipient({ ...base, unsubscribed: ['weekly'] })).toBe(false);
    expect(isWeeklyRecipient({ ...base, unsubscribed: ['all'] })).toBe(false);
    expect(isWeeklyRecipient({ ...base, email: null })).toBe(false);
    expect(isWeeklyRecipient({ ...base, email: 'not-an-email' })).toBe(false);
  });
});

describe('weekly email', () => {
  it('has one link to the issue and one signed weekly unsubscribe', () => {
    const e = renderWeekly(ISSUE, 'user-1', { origin: 'https://1press.com/', secret: 's3cret' });
    expect(e.subject).toBe('1press weekly #3: Linear settings');
    const links = [...e.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    const unsub = links.filter((l) => l!.includes('/unsubscribe'));
    const rest = new Set(links.filter((l) => !l!.includes('/unsubscribe')));
    expect(unsub.length).toBeGreaterThanOrEqual(1);
    expect(new Set(unsub).size).toBe(1);
    expect([...rest]).toEqual(['https://1press.com/weekly/3-linear-settings']);
    const token = decodeURIComponent(unsub[0]!.split('token=')[1]!.replace(/&amp;/g, '&'));
    expect(verifyUnsubscribe(token, 's3cret')).toEqual({ userId: 'user-1', kind: 'weekly' });
    expect(e.token).toBe(token);
    expect(e.text).toContain('Settings that read like a list.');
  });
});
