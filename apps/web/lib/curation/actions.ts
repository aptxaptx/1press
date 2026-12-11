'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { as, userClaims } from '@1press/db';
import { IMAGE_EXT, imageInfo } from '@1press/community/studio';
import { getSessionUser, isCurator, requireUser } from '@/lib/auth';
import { writeMedia } from '@/lib/media';
import { parseSubmissionUrl } from './validate';

export interface SubmitState {
  ok?: boolean;
  error?: string;
  /** Echoed back so a validation error does not clear the form (React resets it). */
  values?: { url: string; note: string };
}

const MAX_FILES = 4;
const MAX_BYTES = 8 * 1024 * 1024;
const DAILY_LIMIT = 10;

export async function submitApp(_prev: SubmitState, form: FormData): Promise<SubmitState> {
  const user = await requireUser('/submit');
  const values = { url: String(form.get('url') ?? ''), note: String(form.get('note') ?? '') };
  const fail = (error: string): SubmitState => ({ error, values });
  const url = parseSubmissionUrl(values.url);
  if (!url) return fail('Enter the public web address of the app, starting with https://.');
  const note =
    String(form.get('note') ?? '')
      .trim()
      .slice(0, 500) || null;
  const files = form
    .getAll('screenshots')
    .filter(
      (f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f && f.size > 0,
    );
  if (files.length > MAX_FILES) return fail(`Attach up to ${MAX_FILES} screenshots.`);

  const meta: { i: number; url: string; width: number; height: number }[] = [];
  for (const [i, f] of files.entries()) {
    if (f.size > MAX_BYTES) return fail(`${f.name} is over 8 MB.`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const info = imageInfo(bytes);
    if (!info) return fail(`${f.name} is not a PNG, JPEG or WebP image.`);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
    const mediaUrl = await writeMedia(
      `submissions/${user.id}/${hash}${IMAGE_EXT[info.format]}`,
      bytes,
    );
    meta.push({ i, url: mediaUrl, width: info.width, height: info.height });
  }

  const result = await as(userClaims(user.id), async (sql) => {
    const [row] = await sql<{ n: number }[]>`
      select count(*)::int as n from submissions
      where user_id = ${user.id} and created_at > now() - interval '1 day'`;
    if ((row?.n ?? 0) >= DAILY_LIMIT) return 'limit' as const;
    await sql`insert into submissions (user_id, url, note, screenshots, screenshot_meta)
      values (${user.id}, ${url}, ${note}, ${meta.map((m) => m.url)}, ${sql.json(meta)})`;
    return 'ok' as const;
  });
  if (result === 'limit') return fail(`You can submit ${DAILY_LIMIT} apps a day. Thank you.`);
  revalidatePath('/curate');
  return { ok: true };
}

async function curator() {
  const user = await getSessionUser();
  if (!user || !isCurator(user)) throw new Error('Curators only');
  return user;
}

export interface ReviewState {
  error?: string;
  done?: string;
}

const SCREEN_TYPE = /^[a-z0-9-]{1,60}$/;

export async function reviewSubmission(_prev: ReviewState, form: FormData): Promise<ReviewState> {
  const user = await curator();
  const id = String(form.get('id') ?? '');
  const decision = String(form.get('decision') ?? '');
  const reason =
    String(form.get('reason') ?? '')
      .trim()
      .slice(0, 500) || null;
  const type = String(form.get('screen_type') ?? '');
  const category = String(form.get('category') ?? '');
  if (decision !== 'approve' && !reason)
    return { error: 'Write a short reason for the submitter.' };
  try {
    await as(
      userClaims(user.id),
      (sql) => sql`select review_submission(${id}, ${decision}, ${reason},
        ${SCREEN_TYPE.test(type) ? type : null}, ${SCREEN_TYPE.test(category) ? category : null})`,
    );
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Review failed' };
  }
  revalidatePath('/curate');
  revalidatePath('/library');
  return {
    done:
      decision === 'approve'
        ? 'Approved'
        : decision === 'changes'
          ? 'Changes requested'
          : 'Rejected',
  };
}

export async function fixTags(form: FormData): Promise<void> {
  const user = await curator();
  const id = String(form.get('id') ?? '');
  const type = String(form.get('screen_type') ?? '');
  const elements = String(form.get('ui_elements') ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => SCREEN_TYPE.test(e));
  await as(
    userClaims(user.id),
    (sql) =>
      sql`select curate_screen_tags(${id}, ${SCREEN_TYPE.test(type) ? type : null}, ${elements})`,
  );
  revalidatePath('/curate');
}

export async function reviewDraft(form: FormData): Promise<void> {
  const user = await curator();
  const id = String(form.get('id') ?? '');
  const decision = form.get('decision') === 'publish' ? 'publish' : 'reject';
  await as(userClaims(user.id), (sql) => sql`select review_screen(${id}, ${decision})`);
  revalidatePath('/curate');
  revalidatePath('/library');
}

export async function featurePattern(_prev: ReviewState, form: FormData): Promise<ReviewState> {
  const user = await curator();
  const id = String(form.get('id') ?? '');
  const on = form.get('on') === '1';
  try {
    await as(userClaims(user.id), (sql) => sql`select feature_pattern(${id}, ${on})`);
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not change featuring' };
  }
  revalidatePath('/curate');
  revalidatePath('/');
  return { done: on ? 'Featured' : 'Unfeatured' };
}
