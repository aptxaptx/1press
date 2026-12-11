'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { EMAIL_PREFERENCES, verifyUnsubscribe } from '@1press/community';
import { unsubscribe } from '@1press/community/outbox';
import { unsubscribeSecret } from '@1press/community/unsubscribe-secret';
import { db } from '@1press/db';
import { asViewer } from '../db';
import { currentUser } from '../session';

export async function markNotificationsRead(form: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/me/notifications');
  const id = String(form.get('id') ?? '');
  await asViewer(user, (sql) =>
    id === 'all'
      ? sql`update notifications set read_at = now() where user_id = ${user.id} and read_at is null`
      : sql`update notifications set read_at = now() where id = ${id} and user_id = ${user.id} and read_at is null`,
  );
  revalidatePath('/me/notifications');
}

export interface PrefsState {
  ok?: string;
}

/** Checked boxes are the emails the member wants; everything else goes on the unsubscribe list. */
export async function saveEmailPreferences(_prev: PrefsState, form: FormData): Promise<PrefsState> {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/me/notifications');
  const list =
    form.get('none') === 'on'
      ? ['all']
      : EMAIL_PREFERENCES.map((p) => p.kind).filter((kind) => form.get(`email_${kind}`) !== 'on');
  await asViewer(
    user,
    (sql) => sql`update profiles set email_unsubscribed = ${list} where id = ${user.id}`,
  );
  revalidatePath('/me/notifications');
  return { ok: 'Email settings saved.' };
}

export interface UnsubscribeState {
  ok?: string;
  error?: string;
}

/** One-click unsubscribe from a signed email link; no sign-in needed. */
export async function unsubscribeWithToken(
  _prev: UnsubscribeState,
  form: FormData,
): Promise<UnsubscribeState> {
  const claim = verifyUnsubscribe(String(form.get('token') ?? ''), unsubscribeSecret());
  if (!claim)
    return { error: 'This link is not valid. Manage email from your notification settings.' };
  await unsubscribe(db(), claim.userId, claim.kind);
  return { ok: 'Done' };
}
