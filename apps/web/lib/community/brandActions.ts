'use server';

/**
 * Brand builder actions (P10-01 to P10-04). The browser previews with the same pure generators,
 * but the server never trusts its output: it rebuilds the brand from the stored brief, the pick
 * colors it re-reads from the database, and the variant and slider numbers.
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { validateSystem } from '@1press/community';
import type { Sql } from '@1press/db';
import { brandById, colorsForPicks } from './brand';
import {
  buildBrand,
  briefErrors,
  picksError,
  toDraftBrief,
  toSliders,
  toVariants,
  PICKS_MAX,
  type Brand,
  type DraftBrief,
  type Sliders,
  type Variants,
} from './brandState';
import { asViewer } from './db';
import { currentUser, type SessionUser } from './session';
import { UUID, freeSlug, slugify } from './systems';

type Fail = { ok: false; error: string; errors?: string[] };

async function member(): Promise<SessionUser | null> {
  return currentUser();
}

function json(sql: Sql, v: unknown) {
  return sql.json(JSON.parse(JSON.stringify(v)) as never);
}

/** Store the generated parts so lists, the GDPR export and the PDF read them without rebuilding. */
async function storeParts(sql: Sql, id: string, brand: Brand) {
  await sql`
    update brands set
      palette = ${json(sql, brand.palette)},
      type = ${json(sql, brand.type)},
      logo_svgs = ${brand.logos.map((l) => l.svg)},
      voice = ${json(sql, brand.voice)},
      sliders = ${json(sql, brand.sliders)},
      variants = ${json(sql, brand.variants)}
    where id = ${id}`;
}

// ---------------------------------------------------------------------------
// P10-01 start, brief and picks

/** Start a brand for the signed-in member and open it. */
export async function startBrand(): Promise<void> {
  const user = await member();
  if (!user) redirect('/signin?next=%2Fbrand');
  const [row] = await asViewer(
    user,
    (sql) => sql<{ id: string }[]>`
      insert into brands (owner_id, brief) values (${user.id}, ${json(sql, {})}) returning id`,
  );
  revalidatePath('/brand');
  redirect(`/brand/${row!.id}`);
}

export type SaveResult = { ok: true; savedAt: string; pickIds: string[] } | Fail;

/** Autosave the brief and taste picks. Drafts may be incomplete; generation validates them. */
export async function saveBrandDraft(
  id: string,
  input: { brief?: Partial<DraftBrief>; pickIds?: string[] },
): Promise<SaveResult> {
  if (!UUID.test(id)) return { ok: false, error: 'Unknown brand.' };
  const user = await member();
  if (!user) return { ok: false, error: 'Sign in to save.' };
  try {
    return await asViewer(user, async (sql) => {
      const row = await brandById(sql, id, user.id);
      if (!row) return { ok: false, error: 'Unknown brand.' } as const;
      const brief = input.brief ? toDraftBrief({ ...row.brief, ...input.brief }) : row.brief;
      let pickIds = row.pickIds;
      let pickColors = row.pickColors;
      if (input.pickIds) {
        const unique = [...new Set(input.pickIds.map(String))].slice(0, PICKS_MAX);
        const picks = await colorsForPicks(sql, unique);
        pickIds = picks.ids;
        pickColors = picks.colors;
      }
      const [r] = await sql<{ updated_at: Date }[]>`
        update brands set brief = ${json(sql, brief)}, taste_pick_ids = ${pickIds}::uuid[],
          pick_colors = ${pickColors}
        where id = ${id} returning updated_at`;
      return { ok: true, savedAt: r!.updated_at.toISOString(), pickIds } as const;
    });
  } catch {
    return { ok: false, error: 'Could not save. Retrying on your next change.' };
  }
}

// ---------------------------------------------------------------------------
// P10-02 generate and P10-03 refine

export type GenerateResult =
  { ok: true; pickColors: string[]; variants: Variants; sliders: Sliders; ms: number } | Fail;

/** Generate from the saved brief and picks. Resets variants and sliders to the defaults. */
export async function generateBrandAction(id: string): Promise<GenerateResult> {
  if (!UUID.test(id)) return { ok: false, error: 'Unknown brand.' };
  const user = await member();
  if (!user) return { ok: false, error: 'Sign in to generate.' };
  const started = performance.now();
  return asViewer(user, async (sql) => {
    const row = await brandById(sql, id, user.id);
    if (!row) return { ok: false, error: 'Unknown brand.' } as const;
    const errors = briefErrors(row.brief);
    const pickErr = picksError(row.pickIds.length);
    if (pickErr) errors.push(pickErr);
    if (errors.length) return { ok: false, error: 'Finish the brief and picks first.', errors };
    // Pick colors are re-read so a pick that was unpublished since stops counting.
    const picks = await colorsForPicks(sql, row.pickIds);
    const variants = toVariants({});
    const sliders = toSliders({});
    const brand = buildBrand({
      ...row,
      pickIds: picks.ids,
      pickColors: picks.colors,
      variants,
      sliders,
    });
    if (!brand) return { ok: false, error: 'Finish the brief first.' } as const;
    await storeParts(sql, id, brand);
    await sql`
      update brands set taste_pick_ids = ${picks.ids}::uuid[], pick_colors = ${picks.colors},
        generated_at = now()
      where id = ${id}`;
    return {
      ok: true,
      pickColors: picks.colors,
      variants,
      sliders,
      ms: Math.round(performance.now() - started),
    } as const;
  });
}

export type RefineResult = { ok: true; savedAt: string } | Fail;

/** Save slider positions and regenerated part variants. */
export async function saveRefinement(
  id: string,
  input: { sliders: Partial<Sliders>; variants: Partial<Variants> },
): Promise<RefineResult> {
  if (!UUID.test(id)) return { ok: false, error: 'Unknown brand.' };
  const user = await member();
  if (!user) return { ok: false, error: 'Sign in to save.' };
  try {
    return await asViewer(user, async (sql) => {
      const row = await brandById(sql, id, user.id);
      if (!row || !row.generatedAt)
        return { ok: false, error: 'Generate the brand first.' } as const;
      const brand = buildBrand({
        ...row,
        variants: toVariants(input.variants),
        sliders: toSliders(input.sliders),
      });
      if (!brand) return { ok: false, error: 'Finish the brief first.' } as const;
      await storeParts(sql, id, brand);
      const [r] = await sql<{ updated_at: Date }[]>`select updated_at from brands where id = ${id}`;
      return { ok: true, savedAt: r!.updated_at.toISOString() } as const;
    });
  } catch {
    return { ok: false, error: 'Could not save the refinement.' };
  }
}

// ---------------------------------------------------------------------------
// P10-04 ship and use in my AI

export type ShipResult =
  { ok: true; systemId: string; slug: string; version: number; active: boolean } | Fail;

/**
 * Save the brand as a private design system (source 'brand') and publish a new version of it.
 * Shipping again after refining publishes the next version of the same system.
 */
export async function shipBrand(id: string): Promise<ShipResult> {
  if (!UUID.test(id)) return { ok: false, error: 'Unknown brand.' };
  const user = await member();
  if (!user) return { ok: false, error: 'Sign in to ship.' };
  try {
    const result = await asViewer(user, async (sql) => {
      const row = await brandById(sql, id, user.id);
      if (!row || !row.generatedAt)
        return { ok: false, error: 'Generate the brand first.' } as const;
      const brand = buildBrand(row);
      if (!brand) return { ok: false, error: 'Finish the brief first.' } as const;
      const check = validateSystem(brand.system);
      if (!check.ok)
        return { ok: false, error: 'The system did not validate.', errors: check.errors } as const;

      const sys = brand.system;
      let systemId = row.system?.id ?? null;
      let slug = row.system?.slug ?? '';
      if (systemId) {
        await sql`update systems set name = ${sys.name}, description = ${sys.description ?? null}
          where id = ${systemId}`;
      } else {
        const base = slugify(`${sys.slug}-brand`);
        for (let attempt = 0; attempt < 4 && !systemId; attempt++) {
          const candidate =
            attempt === 0
              ? await freeSlug(sql, base)
              : `${base}-${Math.random().toString(36).slice(2, 7)}`;
          try {
            const [s] = await sql<{ id: string }[]>`
              insert into systems (slug, name, description, owner_id, creator_id, source, visibility, status)
              values (${candidate}, ${sys.name}, ${sys.description ?? null}, ${user.id}, ${user.id},
                'brand', 'private', 'published')
              returning id`;
            systemId = s!.id;
            slug = candidate;
          } catch (e) {
            // Another member's private system may hold the slug; RLS hides it from freeSlug.
            if ((e as { code?: string }).code !== '23505') throw e;
          }
        }
        if (!systemId)
          return { ok: false, error: 'Could not pick a name for the system.' } as const;
      }
      await sql`select publish_system_version(${systemId}, ${json(sql, sys.tokens)},
        ${json(sql, sys.components)}, ${json(sql, sys.rules)}, ${sys.prompt})`;
      await sql`update brands set system_id = ${systemId}, shipped_at = now() where id = ${id}`;
      const [v] = await sql<{ version: number; active: boolean }[]>`
        select v.version,
          exists (select 1 from workspaces w where w.user_id = ${user.id} and w.active_system_id = s.id) as active
        from systems s join system_versions v on v.id = s.current_version_id where s.id = ${systemId}`;
      return {
        ok: true,
        systemId,
        slug,
        version: Number(v!.version),
        active: Boolean(v!.active),
      } as const;
    });
    revalidatePath(`/brand/${id}`);
    return result;
  } catch {
    return { ok: false, error: 'Could not save the system. Try again.' };
  }
}

export type ActiveResult = { ok: true } | Fail;

/** Make the brand's shipped system the member's active workspace system (MCP get_my_system). */
export async function activateBrandSystem(id: string): Promise<ActiveResult> {
  if (!UUID.test(id)) return { ok: false, error: 'Unknown brand.' };
  const user = await member();
  if (!user) return { ok: false, error: 'Sign in first.' };
  try {
    const result = await asViewer(user, async (sql) => {
      const row = await brandById(sql, id, user.id);
      if (!row?.system) return { ok: false, error: 'Ship the brand as a system first.' } as const;
      await sql`
        insert into workspaces (user_id, active_system_id) values (${user.id}, ${row.system.id})
        on conflict (user_id) do update set active_system_id = excluded.active_system_id`;
      return { ok: true } as const;
    });
    revalidatePath(`/brand/${id}`);
    revalidatePath('/brand');
    return result;
  } catch {
    return { ok: false, error: 'Could not set the active system.' };
  }
}
