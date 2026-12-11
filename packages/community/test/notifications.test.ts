import { describe, expect, it } from 'vitest';
import {
  applyUnsubscribe,
  NOTIFICATION_KINDS,
  notificationLink,
  notificationText,
  shouldEmail,
  signUnsubscribe,
  verifyUnsubscribe,
} from '../src/notifications';

describe('notification copy', () => {
  it('writes plain sentences with no emoji for every kind', () => {
    for (const k of NOTIFICATION_KINDS) {
      const t = notificationText(k, { handle: 'ann', title: 'Pricing', milestone: 1000 });
      expect(t).toMatch(/\.$/);
      expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(t).not.toMatch(/!/);
    }
    expect(notificationText('new_follower', { handle: 'ann' })).toBe('@ann started following you.');
    expect(notificationText('comment', { handle: 'bo', title: 'Stripe pricing' })).toBe(
      '@bo commented on Stripe pricing.',
    );
    expect(notificationText('pull_milestone', { milestone: 1000, total: 1003 })).toBe(
      'Your work has been pulled 1,000 times.',
    );
    expect(notificationText('comment', {})).toBe('Someone commented on your pattern.');
    expect(notificationText('mystery')).toBe('You have a new notification.');
  });

  it('links to one place', () => {
    expect(notificationLink('comment', { itemType: 'system', slug: 'calm' })).toBe('/s/calm');
    expect(notificationLink('featured', { itemType: 'pattern', slug: 'p1' })).toBe('/p/p1');
    expect(notificationLink('new_follower', { handle: 'ann' })).toBe('/@ann');
    expect(notificationLink('pull_milestone')).toBe('/studio');
  });

  it('links system review outcomes to the system or its editor', () => {
    expect(notificationLink('pattern_approved', { itemType: 'system', slug: 'calm' })).toBe(
      '/s/calm',
    );
    expect(notificationLink('pattern_changes', { itemType: 'system', itemId: 'abc' })).toBe(
      '/studio/systems/edit/abc',
    );
    expect(notificationLink('pattern_changes', { itemId: 'abc' })).toBe('/studio/abc');
  });
});

describe('email decisions', () => {
  it('honors all and per-kind unsubscribes', () => {
    expect(shouldEmail('featured', [])).toBe(true);
    expect(shouldEmail('featured', ['comment'])).toBe(true);
    expect(shouldEmail('featured', ['featured'])).toBe(false);
    expect(shouldEmail('featured', ['all'])).toBe(false);
    expect(shouldEmail('new_follower', [])).toBe(false);
    expect(shouldEmail('unknown', [])).toBe(false);
  });

  it('applies unsubscribes idempotently', () => {
    expect(applyUnsubscribe([], 'comment')).toEqual(['comment']);
    expect(applyUnsubscribe(['comment'], 'comment')).toEqual(['comment']);
    expect(applyUnsubscribe(['comment'], 'all')).toEqual(['all']);
  });

  it('signs and verifies unsubscribe tokens', () => {
    const uid = '7f1c3e2a-0000-4000-8000-000000000001';
    const t = signUnsubscribe(uid, 'featured', 'secret-1');
    expect(t).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(verifyUnsubscribe(t, 'secret-1')).toEqual({ userId: uid, kind: 'featured' });
    expect(verifyUnsubscribe(signUnsubscribe(uid, 'all', 's'), 's')).toEqual({
      userId: uid,
      kind: 'all',
    });
    expect(verifyUnsubscribe(t, 'secret-2')).toBeNull();
    const [body, sig] = t.split('.') as [string, string];
    const forged = Buffer.from(`${uid}:all`).toString('base64url');
    expect(verifyUnsubscribe(`${forged}.${sig}`, 'secret-1')).toBeNull();
    expect(verifyUnsubscribe(`${body}.${sig.slice(1)}`, 'secret-1')).toBeNull();
    expect(verifyUnsubscribe('garbage', 'secret-1')).toBeNull();
    expect(verifyUnsubscribe(t, '')).toBeNull();
    expect(() => signUnsubscribe(uid, 'featured', '')).toThrow();
    expect(() => signUnsubscribe(uid, 'Bad Kind', 's')).toThrow();
  });
});
