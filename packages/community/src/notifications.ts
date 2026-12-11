/**
 * Notifications (CLAUDE.md section 15, P6-09). Rows are written by database triggers
 * (migration 20261211111000_community_social.sql); this module turns them into copy, decides
 * whether to email, and signs the one unsubscribe link every email carries.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const NOTIFICATION_KINDS = [
  'new_follower',
  'comment',
  'creator_approved',
  'featured',
  'pull_milestone',
  'claim_approved',
  'pattern_approved',
  'pattern_changes',
  'pattern_rejected',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export function isNotificationKind(k: string): k is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(k);
}

/** Payload keys written by the triggers. All optional so old rows still render. */
export interface NotificationPayload {
  followerId?: string;
  authorId?: string;
  handle?: string | null;
  name?: string | null;
  commentId?: string;
  itemType?: string;
  itemId?: string;
  title?: string | null;
  slug?: string | null;
  milestone?: number;
  total?: number;
  applicationId?: string;
  claimId?: string;
  domain?: string;
  /** Curator's note on a pattern review (changes requested or rejected). */
  reason?: string | null;
}

/**
 * Kinds that email by default. New followers stay in-app only, so a popular creator is not
 * flooded; everything else is rare enough to send.
 */
export const EMAIL_KINDS: readonly NotificationKind[] = [
  'comment',
  'creator_approved',
  'featured',
  'pull_milestone',
  'claim_approved',
  'pattern_approved',
  'pattern_changes',
  'pattern_rejected',
];

/**
 * The unsubscribe key a kind is filed under. The three pattern review outcomes share one switch,
 * so a creator turns review emails off once.
 */
export function emailGroup(kind: string): string {
  return kind.startsWith('pattern_') ? 'pattern_review' : kind;
}

/** Email switches shown in notification settings, in order. Keys are unsubscribe kinds. */
export const EMAIL_PREFERENCES: readonly { kind: string; label: string; hint: string }[] = [
  {
    kind: 'comment',
    label: 'Comments on your work',
    hint: 'When someone comments on a pattern or system you made.',
  },
  {
    kind: 'pattern_review',
    label: 'Review decisions',
    hint: 'When a curator approves, rejects or asks for changes.',
  },
  { kind: 'featured', label: 'Featured work', hint: 'When a curator features your work.' },
  { kind: 'pull_milestone', label: 'Pull milestones', hint: 'At 100, 1,000 and 10,000 pulls.' },
  { kind: 'claim_approved', label: 'Claims', hint: 'When a claim you made is approved.' },
  {
    kind: 'creator_approved',
    label: 'Creator application',
    hint: 'When your application is approved.',
  },
  { kind: 'first_pull', label: 'First pull tips', hint: 'One email after your first pull.' },
  { kind: 'weekly', label: 'Weekly breakdown', hint: 'One standout app, every week.' },
  {
    kind: 'benchmark',
    label: 'Monthly benchmark',
    hint: 'How AI output with 1press compares, once a month.',
  },
];

export function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

function who(p: NotificationPayload): string {
  if (p.handle) return `@${p.handle}`;
  if (p.name) return p.name;
  return 'Someone';
}

function itemName(p: NotificationPayload): string {
  if (p.title) return p.title;
  return p.itemType === 'system' ? 'your design system' : 'your pattern';
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** One plain sentence for the in-app list. No emoji, no hype. */
export function notificationText(kind: string, payload: NotificationPayload = {}): string {
  switch (kind) {
    case 'new_follower':
      return `${who(payload)} started following you.`;
    case 'comment':
      return `${who(payload)} commented on ${itemName(payload)}.`;
    case 'creator_approved':
      return 'Your creator application was approved. You can publish from the studio.';
    case 'featured':
      return `${cap(itemName(payload))} is now featured on 1press.`;
    case 'pull_milestone':
      return `Your work has been pulled ${formatCount(payload.milestone ?? payload.total ?? 0)} times.`;
    case 'claim_approved':
      return payload.domain
        ? `Your claim for ${payload.domain} was approved. Pulls now credit you.`
        : 'Your claim was approved. Pulls now credit you.';
    case 'pattern_approved':
      return `${cap(itemName(payload))} was approved and is now published.`;
    case 'pattern_changes':
      return `A curator asked for changes to ${itemName(payload)}.`;
    case 'pattern_rejected':
      return `${cap(itemName(payload))} was not approved.`;
    default:
      return 'You have a new notification.';
  }
}

/** The single link a notification (and its email) points to. Relative to the site root. */
export function notificationLink(kind: string, payload: NotificationPayload = {}): string {
  switch (kind) {
    case 'new_follower':
      return payload.handle ? `/@${payload.handle}` : '/me';
    case 'comment':
    case 'featured':
      if (payload.slug) return `${payload.itemType === 'system' ? '/s/' : '/p/'}${payload.slug}`;
      return '/studio';
    case 'pattern_approved':
      if (payload.itemType === 'system')
        return payload.slug ? `/s/${payload.slug}` : '/studio/systems';
      return payload.slug ? `/p/${payload.slug}` : '/studio';
    case 'pattern_changes':
    case 'pattern_rejected':
      if (payload.itemType === 'system')
        return payload.itemId ? `/studio/systems/edit/${payload.itemId}` : '/studio/systems';
      return payload.itemId ? `/studio/${payload.itemId}` : '/studio';
    case 'creator_approved':
    case 'pull_milestone':
    case 'claim_approved':
      return '/studio';
    default:
      return '/me';
  }
}

/**
 * Whether to email this kind to a person whose profiles.email_unsubscribed holds `unsubscribed`.
 * 'all' turns every email off; a kind name turns that kind off.
 */
export function shouldEmail(kind: string, unsubscribed: readonly string[] = []): boolean {
  if (!isNotificationKind(kind) || !EMAIL_KINDS.includes(kind)) return false;
  return (
    !unsubscribed.includes('all') &&
    !unsubscribed.includes(kind) &&
    !unsubscribed.includes(emailGroup(kind))
  );
}

/** Apply an unsubscribe to the stored list (idempotent; 'all' collapses the list). */
export function applyUnsubscribe(current: readonly string[], kind: string): string[] {
  if (kind === 'all') return ['all'];
  if (current.includes('all') || current.includes(kind)) return [...current];
  return [...current, kind];
}

// Unsubscribe tokens -------------------------------------------------------------------------

/** Notification kinds, lifecycle email kinds (e.g. 'weekly') and 'all' share one token format. */
const KIND_RE = /^[a-z0-9_]{1,40}$/;

export interface UnsubscribeClaim {
  userId: string;
  /** A notification or email kind, or 'all'. */
  kind: string;
}

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function mac(body: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(`unsubscribe:${body}`).digest();
}

/**
 * A stateless unsubscribe token: base64url("userId:kind") + "." + HMAC-SHA256 with a server
 * secret. It never expires, so old emails keep working; rotating the secret revokes all.
 */
export function signUnsubscribe(userId: string, kind: string, secret: string): string {
  if (!secret) throw new Error('unsubscribe secret is required');
  if (!userId || userId.includes(':')) throw new Error('invalid user id');
  if (!KIND_RE.test(kind)) throw new Error(`invalid kind ${kind}`);
  const body = b64url(`${userId}:${kind}`);
  return `${body}.${b64url(mac(body, secret))}`;
}

/** The claim inside a valid token, or null when it is malformed or the signature is wrong. */
export function verifyUnsubscribe(token: string, secret: string): UnsubscribeClaim | null {
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts as [string, string];
  if (!/^[A-Za-z0-9_-]+$/.test(body) || !/^[A-Za-z0-9_-]+$/.test(sig)) return null;
  const expected = mac(body, secret);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const decoded = Buffer.from(body, 'base64url').toString('utf8');
  const i = decoded.indexOf(':');
  if (i <= 0) return null;
  const userId = decoded.slice(0, i);
  const kind = decoded.slice(i + 1);
  if (!KIND_RE.test(kind)) return null;
  return { userId, kind };
}
