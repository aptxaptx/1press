import { describe, expect, it, vi } from 'vitest';
import { shouldEmail, emailGroup, notificationLink, notificationText } from '../src/notifications';
import { emailForNotification, previousMonth, resendSender, unsubscribeUrls } from '../src/outbox';
import { unsubscribeSecret } from '../src/unsubscribe-secret';

describe('notification emails', () => {
  it('maps each emailed kind to a template, and skips in-app only kinds', () => {
    expect(emailForNotification('new_follower', { handle: 'ann' })).toBeNull();
    expect(emailForNotification('comment', { handle: 'bo' })).toBeNull();
    expect(emailForNotification('comment', { handle: 'bo', slug: 'p1', title: 'Pricing' })).toEqual(
      {
        kind: 'comment',
        data: {
          authorName: undefined,
          authorHandle: 'bo',
          itemTitle: 'Pricing',
          itemType: 'pattern',
          slug: 'p1',
        },
      },
    );
    expect(emailForNotification('pull_milestone', { milestone: 100, total: 104 })).toEqual({
      kind: 'pull_milestone',
      data: { milestone: 100 },
    });
    expect(
      emailForNotification('pattern_changes', { itemId: 'abc', title: 'Calm', reason: 'Crop it' }),
    ).toMatchObject({
      kind: 'pattern_review',
      data: { decision: 'changes', patternId: 'abc', reason: 'Crop it' },
    });
  });

  it('files the three review outcomes under one switch', () => {
    expect(emailGroup('pattern_rejected')).toBe('pattern_review');
    expect(shouldEmail('pattern_approved', ['pattern_review'])).toBe(false);
    expect(shouldEmail('pattern_approved', ['comment'])).toBe(true);
    expect(notificationLink('pattern_approved', { slug: 'calm' })).toBe('/p/calm');
    expect(notificationLink('pattern_changes', { itemId: 'abc' })).toBe('/studio/abc');
    expect(notificationText('pattern_rejected', {})).toBe('Your pattern was not approved.');
  });
});

describe('outbox helpers', () => {
  it('builds the page link and the one-click link', () => {
    expect(unsubscribeUrls('https://1press.com/', 'a.b')).toEqual({
      page: 'https://1press.com/unsubscribe?token=a.b',
      oneClick: 'https://1press.com/unsubscribe/one-click?token=a.b',
    });
  });

  it('names the previous UTC month', () => {
    expect(previousMonth(new Date('2026-01-03T00:00:00Z'))).toEqual({
      ref: '2025-12',
      label: 'December 2025',
    });
  });

  it('sends through Resend and surfaces errors', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ id: 're_1' }), { status: 200 }));
    const send = resendSender('key', '1press <hello@1press.com>', ok as unknown as typeof fetch);
    await expect(
      send({ to: 'a@b.dev', subject: 's', html: 'h', text: 't', headers: {} }),
    ).resolves.toEqual({ id: 're_1' });
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer key');
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: '1press <hello@1press.com>',
      to: 'a@b.dev',
    });
    const bad = vi.fn(
      async () => new Response(JSON.stringify({ message: 'nope' }), { status: 422 }),
    );
    await expect(
      resendSender(
        'k',
        'f',
        bad as unknown as typeof fetch,
      )({ to: 'a', subject: '', html: '', text: '', headers: {} }),
    ).rejects.toThrow('nope');
  });

  it('requires a real unsubscribe secret in production', () => {
    expect(unsubscribeSecret({ ONEPRESS_UNSUBSCRIBE_SECRET: 's' })).toBe('s');
    expect(unsubscribeSecret({})).toMatch(/dev-only/);
    expect(() => unsubscribeSecret({ NODE_ENV: 'production' })).toThrow();
  });
});
