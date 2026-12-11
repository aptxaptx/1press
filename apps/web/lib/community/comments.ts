import { buildThread, type ThreadNode } from '@1press/community/social';
import { asViewer } from './db';
import type { SessionUser } from './session';

export interface CommentView {
  id: string;
  parentId: string | null;
  createdAt: string;
  edited: boolean;
  status: 'visible' | 'hidden' | 'removed';
  body: string;
  mine: boolean;
  author: { id: string; handle: string | null; name: string; avatarUrl: string | null };
}

export type CommentNode = ThreadNode<CommentView>;

/**
 * The thread on one item as the viewer may see it (comments_read RLS: visible comments, plus
 * the viewer's own and, for curators, everything). Removed comments keep their place only when
 * they have replies, with the text dropped.
 */
export async function loadThread(
  viewer: SessionUser | null,
  itemType: string,
  itemId: string,
): Promise<{ nodes: CommentNode[]; total: number }> {
  const rows = await asViewer(
    viewer,
    (sql) => sql<Record<string, unknown>[]>`
      select c.id, c.parent_id, c.created_at, c.updated_at, c.status, c.body, c.user_id,
        p.handle, coalesce(p.name, p.handle, 'Member') as name, p.avatar_url
      from comments c left join profiles p on p.id = c.user_id
      where c.item_type = ${itemType} and c.item_id = ${itemId}
      order by c.created_at
      limit 500`,
  );
  const views: CommentView[] = rows.map((r) => {
    const created = new Date(r.created_at as string);
    const updated = new Date(r.updated_at as string);
    const status = r.status as CommentView['status'];
    return {
      id: String(r.id),
      parentId: (r.parent_id as string | null) ?? null,
      createdAt: created.toISOString(),
      edited: status === 'visible' && updated.getTime() - created.getTime() > 5_000,
      status,
      body: status === 'removed' ? '' : String(r.body),
      mine: viewer?.id === r.user_id,
      author: {
        id: String(r.user_id),
        handle: (r.handle as string | null) ?? null,
        name: String(r.name),
        avatarUrl: (r.avatar_url as string | null) ?? null,
      },
    };
  });
  const hasReplies = new Set(views.map((v) => v.parentId).filter(Boolean));
  const shown = views.filter((v) => v.status !== 'removed' || hasReplies.has(v.id));
  return { nodes: buildThread(shown), total: views.filter((v) => v.status === 'visible').length };
}

/** "3 hours ago" style text for comment times; absolute date after a week. */
export function timeAgo(iso: string, now = new Date()): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
