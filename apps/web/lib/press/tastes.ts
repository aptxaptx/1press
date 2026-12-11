/** Tastes a press can use: the built-in four plus every published public design system. */
import { db } from '@1press/db';
import {
  BUILTIN_TASTES,
  SURPRISE_ID,
  getBuiltinTaste,
  systemToTaste,
  type SystemTokensLike,
  type Taste,
} from '@1press/taste/press/index';

interface SystemRow {
  slug: string;
  name: string;
  description: string | null;
  tokens: SystemTokensLike;
}

async function systemRows(slug?: string): Promise<SystemRow[]> {
  const sql = db();
  try {
    return (await sql`
      select s.slug, s.name, s.description, v.tokens
      from public.systems s
      join public.system_versions v on v.id = s.current_version_id
      where s.status = 'published' and s.visibility = 'public'
        ${slug ? sql`and s.slug = ${slug}` : sql``}
      order by s.updated_at desc
      limit 24
    `) as unknown as SystemRow[];
  } catch {
    return [];
  }
}

const toTaste = (r: SystemRow) =>
  systemToTaste({ slug: r.slug, name: r.name, description: r.description, tokens: r.tokens });

export async function listTastes(): Promise<{ builtin: Taste[]; systems: Taste[] }> {
  return { builtin: BUILTIN_TASTES, systems: (await systemRows()).map(toTaste) };
}

/** Resolve a taste id from the form or the database. `surprise` is valid only as input. */
export async function resolveTaste(id: string): Promise<Taste | null> {
  const builtin = getBuiltinTaste(id);
  if (builtin) return builtin;
  if (id.startsWith('system:')) {
    const slug = id.slice('system:'.length);
    if (!/^[a-z0-9-]+$/.test(slug)) return null;
    const [row] = await systemRows(slug);
    return row ? toTaste(row) : null;
  }
  return null;
}

export async function isValidTasteInput(id: string): Promise<boolean> {
  return id === SURPRISE_ID || (await resolveTaste(id)) !== null;
}
