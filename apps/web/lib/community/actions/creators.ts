'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { hashInviteCode, newInviteCode } from '@1press/community';
import { asViewer } from '../db';
import { currentUser, isCurator } from '../session';

export interface FormState {
  error?: string;
  ok?: string;
  code?: string;
}

function validUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function applyAsCreator(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/creators/apply');
  const portfolio = String(form.get('portfolio') ?? '').trim();
  const note = String(form.get('note') ?? '')
    .trim()
    .slice(0, 1000);
  if (!validUrl(portfolio)) return { error: 'Enter a full portfolio link, starting with https://' };
  try {
    await asViewer(
      user,
      (sql) =>
        sql`insert into creator_applications (profile_id, portfolio_url, note) values (${user.id}, ${portfolio}, ${note || null})`,
    );
  } catch {
    return { error: 'You already have an application in review.' };
  }
  return { ok: 'Application sent. A curator will review it, usually within a week.' };
}

export async function reviewApplication(form: FormData): Promise<void> {
  const user = await currentUser();
  if (!isCurator(user)) redirect('/creators');
  const id = String(form.get('id') ?? '');
  const approve = form.get('decision') === 'approve';
  const reason = String(form.get('reason') ?? '').trim() || null;
  await asViewer(
    user,
    (sql) => sql`select review_creator_application(${id}, ${approve}, ${reason})`,
  );
  revalidatePath('/creators/review');
}

export async function createInvite(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!isCurator(user) || !user) return { error: 'Only curators create invites.' };
  const note =
    String(form.get('note') ?? '')
      .trim()
      .slice(0, 200) || null;
  const code = newInviteCode();
  await asViewer(
    user,
    (sql) =>
      sql`insert into creator_invites (code_hash, note, created_by) values (${hashInviteCode(code)}, ${note}, ${user.id})`,
  );
  revalidatePath('/creators/review');
  return { ok: 'Invite created. Copy the link now; it is shown once.', code };
}

export async function redeemInvite(form: FormData): Promise<void> {
  const code = String(form.get('code') ?? '');
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/creators/invite/${code}`)}`);
  try {
    await asViewer(user, (sql) => sql`select redeem_creator_invite(${code})`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    const reason = /expired/.test(msg) ? 'expired' : /used/.test(msg) ? 'used' : 'invalid';
    redirect(`/creators/invite/${encodeURIComponent(code)}?error=${reason}`);
  }
  redirect('/studio?welcome=1');
}
