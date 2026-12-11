import { createHash, randomBytes } from 'node:crypto';

/** Invite codes: 20 url-safe characters, stored as SHA-256 hex (matches redeem_creator_invite). */
export function newInviteCode(): string {
  return randomBytes(15).toString('base64url');
}

export function hashInviteCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function inviteHref(code: string, origin = ''): string {
  return `${origin}/creators/invite/${encodeURIComponent(code)}`;
}
