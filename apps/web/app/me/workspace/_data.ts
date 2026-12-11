/**
 * Workspace (P7-02): the member's active design system, which get_my_system returns in every
 * connected AI tool (services/mcp/src/repo.rs `get_my_system`).
 */
import { db } from '@1press/db';
import { currentUser } from '@/lib/community/session';
import { getViewer } from '@/lib/press/viewer';

/** The signed-in member. Auth (P1-30) is not on main yet: either lane's dev session counts. */
export async function workspaceUserId(): Promise<string | null> {
  const viewer = await getViewer();
  if (viewer.userId) return viewer.userId;
  return (await currentUser())?.id ?? null;
}

export interface WorkspaceSystem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  version: number | null;
  own: boolean;
  visibility: string;
  active: boolean;
}

/** Systems the member can make active: their own, plus public systems they pulled recently. */
export async function workspaceSystems(userId: string): Promise<WorkspaceSystem[]> {
  const rows = await db()<WorkspaceSystem[]>`
    with pulled as (
      select item_id, max(created_at) as at from public.pulls
      where user_id = ${userId} and item_type = 'system' and item_id is not null
      group by item_id order by at desc limit 20
    )
    select s.id, s.slug, s.name, s.description, v.version,
      (s.owner_id = ${userId}) as own, s.visibility,
      coalesce(w.active_system_id = s.id, false) as active
    from public.systems s
    left join public.system_versions v on v.id = s.current_version_id
    left join public.workspaces w on w.user_id = ${userId}
    left join pulled p on p.item_id = s.id
    where s.owner_id = ${userId}
       or (p.item_id is not null and s.visibility = 'public' and s.status = 'published')
       or w.active_system_id = s.id
    order by (coalesce(w.active_system_id = s.id, false)) desc, (s.owner_id = ${userId}) desc,
      p.at desc nulls last, s.updated_at desc
    limit 50`;
  return rows.map((r) => ({ ...r, own: Boolean(r.own), active: Boolean(r.active) }));
}

/** May this member make the system active? Own systems, or public published ones. */
export async function canActivate(userId: string, systemId: string): Promise<boolean> {
  const rows = await db()`
    select 1 from public.systems
    where id = ${systemId} and current_version_id is not null
      and (owner_id = ${userId} or (visibility in ('public', 'unlisted') and status = 'published'))`;
  return rows.length > 0;
}

export async function setActive(userId: string, systemId: string | null): Promise<void> {
  await db()`
    insert into public.workspaces (user_id, active_system_id) values (${userId}, ${systemId})
    on conflict (user_id) do update set active_system_id = excluded.active_system_id`;
}

/** Public URL of the account MCP endpoint, for the connect snippet. */
export function accountMcpUrl(): string {
  const base = (process.env.MCP_PUBLIC_URL || 'https://mcp.1press.com').replace(/\/+$/, '');
  return `${base}/account/mcp`;
}
