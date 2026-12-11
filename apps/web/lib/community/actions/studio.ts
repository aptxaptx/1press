'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  canEditPattern,
  cleanWhy,
  parseTagList,
  submissionErrors,
  type WhyPoint,
} from '@1press/community/studio';
import { asViewer } from '../db';
import { currentUser, isCreator, isCurator } from '../session';
import { COLOR_ROLES, patternById } from '../studio';

export interface StudioFormState {
  error?: string;
  errors?: string[];
  ok?: string;
}

const HEX = /^#[0-9a-f]{6}$/i;

function str(form: FormData, key: string, max = 2000): string {
  return String(form.get(key) ?? '')
    .trim()
    .slice(0, max);
}

export async function saveStudioPattern(
  _prev: StudioFormState,
  form: FormData,
): Promise<StudioFormState> {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/studio');
  if (!isCreator(user)) return { error: 'Only creators use the studio.' };
  const id = str(form, 'id', 64);
  const submit = form.get('intent') === 'submit';

  const why: WhyPoint[] = [];
  for (let i = 0; i < 5; i++) {
    why.push({
      title: str(form, `why_title_${i}`, 80),
      body: str(form, `why_body_${i}`, 400),
      principle: str(form, `why_principle_${i}`, 60),
    });
  }
  const cleaned = cleanWhy(why);
  const colors: Record<string, string> = {};
  for (const role of COLOR_ROLES) {
    const v = str(form, `color_${role}`, 7).toLowerCase();
    if (v) colors[role] = v;
  }
  const draft = {
    title: str(form, 'title', 120),
    summary: str(form, 'summary', 300),
    screenType: str(form, 'screen_type', 60) || null,
    why: cleaned,
    prompt: str(form, 'prompt', 6000),
    colors,
  };
  if (draft.title.length < 3)
    return { errors: ['Give the pattern a title of at least 3 characters.'] };
  if (Object.values(colors).some((c) => !HEX.test(c)))
    return { errors: ['Colors must be 6-digit hex values like #5b45e0.'] };
  if (submit) {
    const errors = submissionErrors(draft);
    if (errors.length) return { errors };
  }

  const result = await asViewer(user, async (sql) => {
    const p = await patternById(sql, id);
    if (!p || p.creatorId !== user.id) return 'missing';
    if (!canEditPattern(p.status)) return 'locked';
    const tokens = { ...(p.tokens ?? {}), colors };
    await sql`update screens set title = ${draft.title}, screen_type = ${draft.screenType},
        ui_elements = ${parseTagList(str(form, 'ui_elements', 500))},
        styles = ${parseTagList(str(form, 'styles', 500))},
        colors = ${Object.values(colors)}
      where id = ${p.screenId} and status = 'draft'`;
    await sql`update patterns set title = ${draft.title}, summary = ${draft.summary || null},
        prompt = ${draft.prompt}, why = ${sql.json(cleaned as never)}, tokens = ${sql.json(tokens as never)},
        status = ${submit ? 'review' : 'draft'}
      where id = ${id}`;
    return 'ok';
  });
  if (result === 'missing') return { error: 'That pattern was not found in your studio.' };
  if (result === 'locked')
    return { error: 'This pattern is in review or published and cannot be edited.' };
  revalidatePath('/studio');
  revalidatePath(`/studio/${id}`);
  if (submit) redirect('/studio?submitted=1');
  return { ok: 'Draft saved.' };
}

/** Pull a pattern back from review to keep editing. */
export async function withdrawStudioPattern(form: FormData): Promise<void> {
  const user = await currentUser();
  if (!user || !isCreator(user)) redirect('/studio');
  const id = str(form, 'id', 64);
  await asViewer(
    user,
    (sql) =>
      sql`update patterns set status = 'draft' where id = ${id} and creator_id = ${user.id} and status = 'review'`,
  );
  revalidatePath('/studio');
  redirect(`/studio/${id}`);
}

export async function reviewStudioPattern(
  _prev: StudioFormState,
  form: FormData,
): Promise<StudioFormState> {
  const user = await currentUser();
  const system = str(form, 'kind', 10) === 'system';
  const noun = system ? 'design system' : 'pattern';
  if (!isCurator(user) || !user) return { error: `Only curators review a ${noun}.` };
  const id = str(form, 'id', 64);
  const decision = str(form, 'decision', 10);
  const reason = str(form, 'reason', 1000);
  if (!['approve', 'changes', 'reject'].includes(decision)) return { error: 'Choose a decision.' };
  if (decision !== 'approve' && !reason)
    return { error: 'Write a reason. The creator sees it with your decision.' };
  try {
    await asViewer(user, (sql) =>
      system
        ? sql`select review_system(${id}, ${decision}, ${reason || null})`
        : sql`select review_pattern(${id}, ${decision}, ${reason || null})`,
    );
  } catch {
    return { error: `This ${noun} is no longer in review.` };
  }
  revalidatePath('/studio/review');
  if (system) revalidatePath('/systems');
  return {
    ok:
      decision === 'approve'
        ? 'Approved and published.'
        : decision === 'changes'
          ? 'Changes requested.'
          : 'Rejected.',
  };
}
