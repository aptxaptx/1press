/**
 * Who is looking: a member or an anonymous visitor. Backed by main's auth (lib/auth, P1-30).
 */
import { sessionUserId } from '@/lib/auth';

export interface Viewer {
  userId: string | null;
  isMember: boolean;
}

/** Legacy dev cookie (a profiles.id), still honored outside production by lib/auth. */
export const DEV_USER_COOKIE = 'op_dev_uid';

export async function getViewer(): Promise<Viewer> {
  const userId = await sessionUserId();
  return userId ? { userId, isMember: true } : { userId: null, isMember: false };
}
