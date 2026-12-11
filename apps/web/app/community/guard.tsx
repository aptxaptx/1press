import { notFound } from 'next/navigation';
import { isCurator, requireUser, type SessionUser } from '@/lib/community/session';

/** Curator-only pages: sign in first, then 404 for everyone who is not a curator or admin. */
export async function requireCurator(next: string): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!isCurator(user)) notFound();
  return user;
}
