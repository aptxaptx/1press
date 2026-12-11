import type { Sql } from '@1press/db';
import { badgesFor, cleanLinks, type Badge, type ProfileLink } from '@1press/community';
import { num } from './db';

export interface PublicProfile {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  links: ProfileLink[];
  specialties: string[];
  badges: Badge[];
  role: string;
  foundingNumber: number | null;
  creatorSince: Date | null;
  pulls: number;
  pulls7d: number;
  followers: number;
  following: number;
}

export interface WorkItem {
  kind: 'pattern' | 'system';
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  imageUrl: string | null;
  /** Light-mode canvas, surface, ink, accent and accent-soft of a system's current version. */
  swatches: string[];
  pulls: number;
  featured: boolean;
}

const SWATCH_ROLES = ['canvas', 'surface', 'ink', 'accent', 'accent-soft'];
const HEX = /^#[0-9a-f]{3,8}$/i;

export async function profileByHandle(sql: Sql, handle: string): Promise<PublicProfile | null> {
  const rows = await sql<Record<string, unknown>[]>`
    select p.id, p.handle, coalesce(p.name, p.handle) as name, p.avatar_url, p.bio, p.location, p.links,
      p.specialties, p.badges, p.role, p.founding_number, p.creator_since,
      coalesce(cs.pulls, 0) as pulls, coalesce(cs.pulls_7d, 0) as pulls_7d, coalesce(cs.followers, 0) as followers,
      (select count(*) from follows f where f.user_id = p.id) as following
    from profiles p left join creator_stats cs on cs.creator_id = p.id
    where p.handle = ${handle}`;
  const r = rows[0];
  if (!r) return null;
  const pulls = num(r.pulls);
  return {
    id: String(r.id),
    handle: String(r.handle),
    name: String(r.name),
    avatarUrl: (r.avatar_url as string | null) ?? null,
    bio: (r.bio as string | null) ?? null,
    location: (r.location as string | null) ?? null,
    links: cleanLinks(r.links),
    specialties: (r.specialties as string[]) ?? [],
    badges: badgesFor((r.badges as string[]) ?? [], pulls),
    role: String(r.role),
    foundingNumber: (r.founding_number as number | null) ?? null,
    creatorSince: (r.creator_since as Date | null) ?? null,
    pulls,
    pulls7d: num(r.pulls_7d),
    followers: num(r.followers),
    following: num(r.following),
  };
}

/** Published patterns and public systems credited to a creator, most pulled first. */
export async function publishedWork(sql: Sql, creatorId: string): Promise<WorkItem[]> {
  const rows = await sql<Record<string, unknown>[]>`
    select 'pattern' as kind, pt.id, pt.slug, pt.title, pt.summary, coalesce(sc.thumb_url, sc.image_url) as image_url,
      null::jsonb as light, coalesce(st.pulls, 0) as pulls, pt.featured_at is not null as featured, pt.created_at
    from patterns pt join screens sc on sc.id = pt.screen_id
    left join item_stats st on st.item_type = 'pattern' and st.item_id = pt.id
    where pt.creator_id = ${creatorId} and pt.status = 'published'
    union all
    select 'system', s.id, s.slug, s.name, s.description, null, sv.tokens -> 'color' -> 'light',
      coalesce(st.pulls, 0), false, s.created_at
    from systems s left join system_versions sv on sv.id = s.current_version_id
    left join item_stats st on st.item_type = 'system' and st.item_id = s.id
    where coalesce(s.creator_id, s.owner_id) = ${creatorId} and s.status = 'published' and s.visibility = 'public'
    order by pulls desc, created_at desc
    limit 60`;
  return rows.map((r) => ({
    kind: r.kind as 'pattern' | 'system',
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title),
    summary: (r.summary as string | null) ?? null,
    imageUrl: (r.image_url as string | null) ?? null,
    swatches: swatchesOf(r.light),
    pulls: num(r.pulls),
    featured: Boolean(r.featured),
  }));
}

function swatchesOf(light: unknown): string[] {
  if (!light || typeof light !== 'object') return [];
  const colors = light as Record<string, unknown>;
  return SWATCH_ROLES.map((k) => colors[k]).filter(
    (c): c is string => typeof c === 'string' && HEX.test(c),
  );
}

export async function isFollowing(sql: Sql, userId: string, creatorId: string): Promise<boolean> {
  const rows =
    await sql`select 1 from follows where user_id = ${userId} and creator_id = ${creatorId}`;
  return rows.length > 0;
}
