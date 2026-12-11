/**
 * Tools lane session API, backed by main's auth (lib/auth, P1-30).
 */
import { sessionUserId } from '@/lib/auth';

export async function currentUserId(): Promise<string | null> {
  return sessionUserId();
}
