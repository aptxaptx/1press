'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@1press/db';
import { isUuid } from '@1press/community/social';
import { sendWeekly, weeklySlug } from '@1press/community/weekly';
import { site } from '@/lib/site';
import { asViewer } from '../db';
import { currentUser, isCurator } from '../session';
import type { ActionResult } from './social';

export type WeeklyFormState = { error?: string; ok?: boolean } | null;

function unsubscribeSecret(): string {
  const s = process.env.ONEPRESS_UNSUBSCRIBE_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production')
    throw new Error('ONEPRESS_UNSUBSCRIBE_SECRET is not set');
  return 'dev-only-unsubscribe-secret';
}

function refresh(slug?: string) {
  revalidatePath('/weekly');
  revalidatePath('/community/weekly');
  if (slug) revalidatePath(`/weekly/${slug}`);
}

/** Create or update an issue from the curator form. New issues get the next number. */
export async function saveIssue(_prev: WeeklyFormState, fd: FormData): Promise<WeeklyFormState> {
  const user = await currentUser();
  if (!isCurator(user)) return { error: 'Only curators write weekly breakdowns.' };
  const id = String(fd.get('id') ?? '');
  const title = String(fd.get('title') ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  const summary = String(fd.get('summary') ?? '').trim() || null;
  const body = String(fd.get('body') ?? '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const appSlug = String(fd.get('app') ?? '').trim();
  if (title.length < 3 || title.length > 120)
    return { error: 'Give the issue a title of 3 to 120 characters.' };
  if (body.length < 20) return { error: 'Write the breakdown first (at least a paragraph).' };
  if (body.length > 50_000) return { error: 'The breakdown is too long.' };
  if (summary && summary.length > 280) return { error: 'Keep the summary under 280 characters.' };
  let savedId = id;
  try {
    savedId = await asViewer(user, async (sql) => {
      const [app] = appSlug
        ? await sql<{ id: string }[]>`select id from apps where slug = ${appSlug}`
        : [];
      if (appSlug && !app) throw new Error('unknown app');
      if (isUuid(id)) {
        const [row] = await sql<{ id: string; number: number }[]>`
          select id, number from weekly_issues where id = ${id}`;
        if (!row) throw new Error('not found');
        await sql`update weekly_issues set title = ${title}, summary = ${summary}, body = ${body},
          app_id = ${app?.id ?? null}, slug = ${weeklySlug(row.number, title)} where id = ${id}`;
        return id;
      }
      const [{ next } = { next: 1 }] = await sql<{ next: number }[]>`
        select coalesce(max(number), 0) + 1 as next from weekly_issues`;
      const [row] = await sql<{ id: string }[]>`
        insert into weekly_issues (number, slug, title, summary, body, app_id, author_id)
        values (${next}, ${weeklySlug(next, title)}, ${title}, ${summary}, ${body}, ${app?.id ?? null}, ${user!.id})
        returning id`;
      return row!.id;
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    if (m === 'unknown app') return { error: `No app with the slug "${appSlug}".` };
    if (/duplicate key/.test(m))
      return { error: 'Another curator just saved an issue. Try again.' };
    return { error: 'Could not save the issue. Try again.' };
  }
  refresh();
  if (!isUuid(id)) redirect(`/community/weekly/${savedId}`);
  return { ok: true };
}

/** Publish now, or move back to draft (only before it was sent). */
export async function setPublished(id: string, publish: boolean): Promise<ActionResult> {
  const user = await currentUser();
  if (!isCurator(user)) return { ok: false, error: 'Only curators publish weekly breakdowns.' };
  if (!isUuid(id)) return { ok: false, error: 'Unknown issue.' };
  const rows = await asViewer(
    user,
    (sql) => sql<{ slug: string }[]>`
      update weekly_issues set published_at = ${publish ? sql`now()` : null}
      where id = ${id} and sent_at is null returning slug`,
  ).catch(() => []);
  if (!rows.length) return { ok: false, error: 'Sent issues stay published.' };
  refresh(rows[0]!.slug);
  return { ok: true };
}

/** Queue the issue for every subscribed member (email_outbox). Once per issue. */
export async function sendIssue(id: string): Promise<ActionResult & { recipients?: number }> {
  const user = await currentUser();
  if (!isCurator(user)) return { ok: false, error: 'Only curators send the weekly.' };
  if (!isUuid(id)) return { ok: false, error: 'Unknown issue.' };
  try {
    const res = await sendWeekly(db(), id, { origin: site.url, secret: unsubscribeSecret() });
    if (!res.ok) return { ok: false, error: res.error };
    refresh();
    return { ok: true, recipients: res.recipients };
  } catch {
    return { ok: false, error: 'Could not queue the emails. Try again.' };
  }
}
