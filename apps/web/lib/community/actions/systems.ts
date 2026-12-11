'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { validateSystem, type DesignSystem } from '@1press/community';
import { asViewer } from '../db';
import { currentUser, isCreator, isCurator, type SessionUser } from '../session';
import { UUID, freeSlug, slugify, systemById, type SystemDraft, type SystemRow } from '../systems';

export type PullResult = { ok: true; versionId: string } | { ok: false; error: string };

/** Log a pull of a system version (Pull button copies the master prompt; export copies a file). */
export async function pullSystem(
  systemId: string,
  versionId: string,
  source: 'copy' | 'export',
): Promise<PullResult> {
  if (!UUID.test(systemId) || !UUID.test(versionId)) return { ok: false, error: 'Unknown system.' };
  if (source !== 'copy' && source !== 'export') return { ok: false, error: 'Unknown source.' };
  const user = await currentUser();
  try {
    const [r] = await asViewer(
      user,
      (sql) =>
        sql<
          { v: string }[]
        >`select log_system_pull(${systemId}, ${source}, 'web', ${versionId}) as v`,
    );
    return { ok: true, versionId: r!.v };
  } catch {
    return { ok: false, error: 'Could not log the pull.' };
  }
}

/** Fork a readable system into the signed-in member's workspace, then open the fork. */
export async function forkSystem(form: FormData): Promise<void> {
  const systemId = String(form.get('systemId') ?? '');
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(String(form.get('back') ?? '/systems'))}`);
  if (!UUID.test(systemId)) redirect('/systems');
  const slug = await asViewer(user, async (sql) => {
    const src = await systemById(sql, systemId);
    if (!src || !src.currentVersionId) return null;
    const base = slugify(`${src.slug}-${user.handle ?? 'fork'}`);
    for (let attempt = 0; attempt < 3; attempt++) {
      const candidate =
        attempt === 0
          ? await freeSlug(sql, base)
          : `${base}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        await sql`select fork_system(${systemId}, ${candidate}, ${src.name})`;
        return candidate;
      } catch (e) {
        if ((e as { code?: string }).code !== '23505') throw e;
      }
    }
    return null;
  });
  if (!slug) redirect('/systems');
  revalidatePath('/systems');
  redirect(`/s/${slug}?forked=1`);
}

// ---------------------------------------------------------------------------
// Editor

export interface EditorPayload {
  name: string;
  description: string;
  draft: SystemDraft;
}

export type EditorResult =
  { ok: true; message: string; id?: string; version?: number } | { ok: false; errors: string[] };

function check(p: EditorPayload, slug = 'draft'): string[] {
  if (!p || typeof p !== 'object' || !p.draft) return ['Nothing to save.'];
  const candidate: DesignSystem = {
    slug,
    name: p.name,
    ...(p.description.trim() ? { description: p.description.trim() } : {}),
    version: 1,
    tokens: p.draft.tokens,
    components: p.draft.components,
    rules: p.draft.rules,
    prompt: p.draft.prompt,
    credit: {},
  };
  return validateSystem(candidate).errors;
}

function canEdit(user: SessionUser, row: SystemRow): boolean {
  return row.ownerId === user.id || isCurator(user);
}

function draftJson(d: SystemDraft): SystemDraft {
  return { tokens: d.tokens, components: d.components, rules: d.rules, prompt: d.prompt };
}

/** Create a new creator system as a draft. Creators only. */
export async function createSystem(p: EditorPayload): Promise<EditorResult> {
  const user = await currentUser();
  if (!user) return { ok: false, errors: ['Sign in to create a design system.'] };
  if (!isCreator(user)) return { ok: false, errors: ['Only creators can publish design systems.'] };
  if (typeof p?.name !== 'string' || !p.name.trim())
    return { ok: false, errors: ['name is required'] };
  const errors = check(p);
  if (errors.length) return { ok: false, errors };
  const id = await asViewer(user, async (sql) => {
    const base = slugify(p.name);
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug =
        attempt === 0
          ? await freeSlug(sql, base)
          : `${base}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        const [r] = await sql<{ id: string }[]>`
          insert into systems (slug, name, description, owner_id, creator_id, source, visibility, status, draft)
          values (${slug}, ${p.name.trim()}, ${p.description.trim() || null}, ${user.id}, ${user.id},
            'creator', 'public', 'draft', ${sql.json(draftJson(p.draft) as never)})
          returning id`;
        return r!.id;
      } catch (e) {
        if ((e as { code?: string }).code !== '23505') throw e;
      }
    }
    return null;
  });
  if (!id) return { ok: false, errors: ['Could not create the system. Try another name.'] };
  return { ok: true, id, message: 'Draft saved.' };
}

/** Save unpublished edits without creating a version. */
export async function saveSystemDraft(id: string, p: EditorPayload): Promise<EditorResult> {
  const user = await currentUser();
  if (!user) return { ok: false, errors: ['Sign in to edit this system.'] };
  if (!UUID.test(id)) return { ok: false, errors: ['Unknown system.'] };
  const errors = check(p);
  if (errors.length) return { ok: false, errors };
  return asViewer(user, async (sql) => {
    const row = await systemById(sql, id);
    if (!row || !canEdit(user, row)) return { ok: false, errors: ['You cannot edit this system.'] };
    await sql`select save_system_draft(${id}, ${p.name}, ${p.description || null}, ${sql.json(draftJson(p.draft) as never)})`;
    revalidatePath(`/s/${row.slug}`);
    return { ok: true, message: 'Draft saved.' } as const;
  });
}

/**
 * Publish the editor contents as the next version. Brand-new public systems go to the curator
 * queue (status review); approved systems and private forks publish directly (D-community-02).
 */
export async function publishSystem(id: string, p: EditorPayload): Promise<EditorResult> {
  const user = await currentUser();
  if (!user) return { ok: false, errors: ['Sign in to publish this system.'] };
  if (!UUID.test(id)) return { ok: false, errors: ['Unknown system.'] };
  const res = await asViewer(user, async (sql) => {
    const row = await systemById(sql, id);
    if (!row || !canEdit(user, row))
      return { ok: false, errors: ['You cannot publish this system.'] } as const;
    const errors = check(p, row.slug);
    if (errors.length) return { ok: false, errors } as const;
    const d = draftJson(p.draft);
    await sql`select save_system_draft(${id}, ${p.name}, ${p.description || null}, null)`;
    const [v] = await sql<{ vid: string }[]>`
      select publish_system_version(${id}, ${sql.json(d.tokens as never)}, ${sql.json(d.components as never)},
        ${sql.json(d.rules as never)}, ${d.prompt}) as vid`;
    const [ver] = await sql<
      { version: number }[]
    >`select version from system_versions where id = ${v!.vid}`;
    let message = `Version ${ver!.version} published.`;
    if (row.status === 'draft' || row.status === 'rejected') {
      if (row.visibility === 'private') {
        await sql`update systems set status = 'published' where id = ${id}`;
      } else {
        await sql`update systems set status = 'review' where id = ${id}`;
        message = `Version ${ver!.version} saved and sent to curators for review.`;
      }
    } else if (row.status === 'review') {
      message = `Version ${ver!.version} saved. The system is still in review.`;
    }
    return { ok: true, message, version: ver!.version, slug: row.slug } as const;
  });
  if (res.ok) {
    revalidatePath(`/s/${res.slug}`);
    revalidatePath('/systems');
    return { ok: true, message: res.message, version: res.version };
  }
  return { ok: false, errors: [...res.errors] };
}

/** Ask curators to make a private fork public. */
export async function submitForPublicReview(form: FormData): Promise<void> {
  const id = String(form.get('systemId') ?? '');
  const user = await currentUser();
  if (!user) redirect('/signin?next=/studio');
  if (!UUID.test(id)) redirect('/systems');
  const slug = await asViewer(user, async (sql) => {
    const row = await systemById(sql, id);
    if (!row || row.ownerId !== user.id || !row.currentVersionId) return null;
    if (row.visibility !== 'private') return row.slug;
    await sql`update systems set visibility = 'public', status = 'review', updated_at = now() where id = ${id}`;
    return row.slug;
  });
  if (!slug) redirect('/systems');
  revalidatePath(`/s/${slug}`);
  redirect(`/s/${slug}?submitted=1`);
}
