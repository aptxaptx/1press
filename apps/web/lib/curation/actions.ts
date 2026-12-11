'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { as, userClaims } from '@1press/db';
import { IMAGE_EXT, imageInfo, slugify } from '@1press/community/studio';
import { buildPrompt, buildVariants } from '@1press/taste/prompt';
import { parseWhyLines, tokensFromSystem, type CapturedSystem } from '@1press/taste/tokens';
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

/**
 * Turn a featured candidate (an Explorer screen the rubric model sent to curators) into a pattern
 * in review. Tokens come from the app version's captured design system; the curator writes the
 * title and 3 to 5 why points, then approves it in the studio review queue.
 */
export interface MakePatternState extends ReviewState {
  /** Echoed back so a validation error does not clear the form (React resets it). */
  values?: { title: string; why: string };
}

export async function makeCandidatePattern(
  _prev: MakePatternState,
  form: FormData,
): Promise<MakePatternState> {
  const user = await curator();
  const id = String(form.get('id') ?? '');
  const values = { title: String(form.get('title') ?? ''), why: String(form.get('why') ?? '') };
  const title = values.title.trim().slice(0, 120);
  const why = parseWhyLines(values.why);
  if (!title) return { error: 'Give the pattern a title.', values };
  if (why.length < 3)
    return { error: 'Write 3 to 5 why points, one per line as "Title: body".', values };
  try {
    const slug = await as(userClaims(user.id), async (sql) => {
      const [row] = await sql<
        {
          app_name: string;
          app_slug: string;
          screen_type: string | null;
          ui_elements: string[];
          rubric: Record<string, number> | null;
          rubric_avg: number | null;
          ds: CapturedSystem | null;
        }[]
      >`
        select a.name as app_name, a.slug as app_slug, s.screen_type, s.ui_elements, s.rubric,
          s.rubric_avg, v.design_system as ds
        from screens s join apps a on a.id = s.app_id
        left join app_versions v on v.id = s.app_version_id
        where s.id = ${id} and s.score_route = 'candidate' and s.status = 'published'`;
      if (!row) throw new Error('That screen is not a featured candidate.');
      const tokens = tokensFromSystem(row.ds);
      const base = slugify(`${row.app_slug} ${title}`).slice(0, 70) || 'pattern';
      const [taken] = await sql<{ n: number }[]>`
        select count(*)::int as n from patterns where slug = ${base} or slug like ${base + '-%'}`;
      const slug = taken?.n ? `${base}-${taken.n + 1}` : base;
      const screenType = row.screen_type ?? 'screen';
      const input = {
        slug,
        title,
        appName: row.app_name,
        screenType,
        tokens,
        why,
        structure: row.ui_elements.length
          ? row.ui_elements.map((e) => e.replace(/-/g, ' '))
          : ['The main content of the screen'],
      };
      await sql`insert into patterns ${sql({
        slug,
        screen_id: id,
        title,
        tokens: sql.json(tokens as never),
        prompt: buildPrompt(input),
        prompt_variants: sql.json(buildVariants(input) as never),
        why: sql.json(why as never),
        rubric: sql.json((row.rubric ?? {}) as never),
        rubric_avg: row.rubric_avg,
        status: 'review',
      })}`;
      return slug;
    });
    revalidatePath('/curate');
    revalidatePath('/studio/review');
    return { done: `Pattern ${slug} is in the review queue` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not make the pattern', values };
  }
}
