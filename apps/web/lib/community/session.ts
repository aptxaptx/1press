/**
 * Community lane session API, now backed by main's auth (lib/auth, P1-30). Kept so lane code
 * keeps its imports; new code should import from '@/lib/auth'.
 */
import { createHmac } from 'node:crypto';
export {
  getSessionUser as currentUser,
  requireUser,
  isCurator,
  isCreator,
  type SessionUser,
} from '@/lib/auth';
import { mockAuthAllowed as authMockAllowed } from '@/lib/auth';

/** Legacy dev cookie, still read in development so lane e2e helpers keep working. */
export const DEV_COOKIE = 'op_lane_session';

export function signSession(userId: string): string {
  const secret = process.env.ONEPRESS_SESSION_SECRET || 'dev-only-community-lane-secret';
  return `${userId}.${createHmac('sha256', secret).update(userId).digest('base64url')}`;
}

export function mockAuthAllowed(): boolean {
  return authMockAllowed();
}
