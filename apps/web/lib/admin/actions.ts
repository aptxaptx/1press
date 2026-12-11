'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { asViewer } from '@/lib/community/db';
import { currentUser } from '@/lib/community/session';
import { isUuid, labelVocab, parseSkip } from './gold';

export interface ActionState {
  ok?: string;
  error?: string;
}

const ROLES = ['member', 'creator', 'curator', 'admin'] as const;
type Role = (typeof ROLES)[number];

/** Put every dead job of one kind back on the queue (admin only; RLS enforces it too). */
export async function replayDeadJobs(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (user?.role !== 'admin') return { error: 'Only admins can replay jobs.' };
  const kind = String(form.get('kind') ?? '').trim();
  if (!kind || kind.length > 64) return { error: 'Choose a job kind.' };
  const rows = await asViewer(
    user,
    (sql) => sql`
      update explorer_jobs set status = 'queued', attempts = 0, run_after = now(), error = null,
        locked_at = null, locked_by = null
      where status = 'dead' and kind = ${kind} returning id`,
  );
  revalidatePath('/admin');
  if (rows.length === 0) return { error: `No dead ${kind} jobs to replay.` };
  return {
    ok: `${rows.length} ${kind} ${rows.length === 1 ? 'job is' : 'jobs are'} back on the queue.`,
  };
}

/** Change a profile's role by handle (admin only). Admins cannot demote themselves. */
export async function changeRole(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (user?.role !== 'admin') return { error: 'Only admins can change roles.' };
  const handle = String(form.get('handle') ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  const role = String(form.get('role') ?? '') as Role;
  if (!/^[a-z0-9_]{2,30}$/.test(handle)) return { error: 'Enter a handle, like dennis.' };
  if (!ROLES.includes(role)) return { error: 'Choose a role.' };
  if (handle === user.handle && role !== 'admin') {
    return { error: 'You cannot remove your own admin role. Ask another admin.' };
  }
  const rows = await asViewer(
    user,
    (sql) => sql<{ id: string; role: string }[]>`
      update profiles set role = ${role} where handle = ${handle} and id <> ${user.id}
      returning id, role`,
  );
  revalidatePath('/admin');
  if (rows.length === 0) {
    return handle === user.handle
      ? { ok: 'You are already an admin.' }
      : { error: `No profile with the handle @${handle}.` };
  }
  return { ok: `@${handle} is now ${role === 'admin' ? 'an admin' : `a ${role}`}.` };
}

function skipParam(list: string[]): string {
  return list.length ? `?skip=${list.join(',')}` : '';
}

/** Save a gold label for one screen, then load the next screen. */
export async function saveGoldLabel(form: FormData): Promise<void> {
  const user = await currentUser();
  if (user?.role !== 'admin' && user?.role !== 'curator') redirect('/signin?next=/admin/gold');
  const screenId = String(form.get('screen_id') ?? '');
  const skip = parseSkip(String(form.get('skip') ?? ''));
  if (!isUuid(screenId)) redirect(`/admin/gold${skipParam(skip)}`);
  await asViewer(user, async (sql) => {
    const vocab = await labelVocab(sql);
    const types = new Set(vocab.screenTypes.map((t) => t.slug));
    const elements = new Set(vocab.uiElements.map((t) => t.slug));
    const screenType = String(form.get('screen_type') ?? '');
    if (!types.has(screenType)) return;
    const uiElements = [
      ...new Set(
        form
          .getAll('ui_elements')
          .map(String)
          .filter((e) => elements.has(e)),
      ),
    ];
    const note =
      String(form.get('note') ?? '')
        .trim()
        .slice(0, 1000) || null;
    await sql`
      insert into gold_labels (screen_id, screen_type, ui_elements, note, labeled_by)
      values (${screenId}, ${screenType}, ${uiElements}::text[], ${note}, ${user.id})
      on conflict (screen_id) do update set screen_type = excluded.screen_type,
        ui_elements = excluded.ui_elements, note = excluded.note, labeled_by = excluded.labeled_by`;
  });
  revalidatePath('/admin/gold');
  redirect(`/admin/gold${skipParam(skip)}`);
}

/** Pass on a screen for this session and load another one. */
export async function skipGoldScreen(form: FormData): Promise<void> {
  const screenId = String(form.get('screen_id') ?? '');
  const skip = parseSkip(String(form.get('skip') ?? ''));
  if (isUuid(screenId) && !skip.includes(screenId)) skip.push(screenId);
  redirect(`/admin/gold${skipParam(skip.slice(-30))}`);
}
