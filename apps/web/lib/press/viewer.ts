/**
 * Who is looking: a member or an anonymous visitor.
 *
 * TODO(P1-30): auth is not built yet. Until main lands its server helper, everyone is anonymous,
 * except in development and tests, where the `op_dev_uid` cookie (a profiles.id) stands in for a
 * signed-in member. The cookie is ignored in production.
 */
import { db } from '@1press/db';
import { cookies } from 'next/headers';
import { isUuid } from './validate';

export interface Viewer {
  userId: string | null;
  isMember: boolean;
}

export const DEV_USER_COOKIE = 'op_dev_uid';
const ANONYMOUS: Viewer = { userId: null, isMember: false };

export async function getViewer(): Promise<Viewer> {
  if (process.env.NODE_ENV === 'production') return ANONYMOUS;
  const jar = await cookies();
  const id = jar.get(DEV_USER_COOKIE)?.value;
  if (!id || !isUuid(id)) return ANONYMOUS;
  const rows = await db()`select id from public.profiles where id = ${id}`;
  return rows.length ? { userId: id, isMember: true } : ANONYMOUS;
}
