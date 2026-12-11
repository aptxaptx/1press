import { notFound, redirect } from 'next/navigation';
import { currentUser, type SessionUser } from '@/lib/community/session';

export type StaffRole = 'curator' | 'admin';

/**
 * Staff gate for /admin pages. Signed-out visitors go to sign-in; signed-in people without the
 * role get a plain 404 so the page does not advertise itself.
 */
export async function requireStaff(
  path: string,
  roles: readonly StaffRole[],
): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(path)}`);
  if (!(roles as readonly string[]).includes(user.role)) notFound();
  return user;
}

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === 'admin';
}

export function isStaff(user: SessionUser | null): boolean {
  return user?.role === 'admin' || user?.role === 'curator';
}
