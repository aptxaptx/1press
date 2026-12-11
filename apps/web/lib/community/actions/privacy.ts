'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { asViewer } from '../db';
import { currentUser, DEV_COOKIE } from '../session';

export type DeleteState = { error?: string } | null;

/** Delete my account (P9-09). The member types their handle to confirm; SQL checks it again. */
export async function deleteMyAccount(_prev: DeleteState, fd: FormData): Promise<DeleteState> {
  const user = await currentUser();
  if (!user) return { error: 'Sign in first.' };
  const confirm = String(fd.get('confirm') ?? '')
    .trim()
    .replace(/^@/, '');
  if (confirm !== (user.handle ?? 'delete')) {
    return {
      error: `Type ${user.handle ? `your handle, ${user.handle},` : '"delete"'} to confirm.`,
    };
  }
  try {
    await asViewer(user, (sql) => sql`select delete_my_account(${confirm})`);
  } catch {
    return { error: 'Could not delete your account. Try again, or write to hello@1press.com.' };
  }
  // Sign out: the lane session cookie (main's auth replaces this when P1-30 lands).
  (await cookies()).delete(DEV_COOKIE);
  redirect('/?account=deleted');
}
