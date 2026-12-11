/**
 * Community social logic (P9-01, P9-03, P9-04, P9-05): item references and links, comment threads,
 * report reasons, feed cursors and collection reordering. Pure functions; the web app and SQL do
 * the reads and writes. Import from '@1press/community/social'. No node imports, so client components
 * can use it; the cursor helpers use Buffer and run on the server.
 */

/** Item types members can save, vote on, collect and comment on. */
export const SOCIAL_ITEM_TYPES = [
  'screen',
  'pattern',
  'system',
  'flow',
  'collection',
  'weekly',
] as const;
export type SocialItemType = (typeof SOCIAL_ITEM_TYPES)[number];
/** Item types a collection can hold (library items only). */
export const COLLECTABLE_TYPES = ['screen', 'pattern', 'system', 'flow'] as const;
export type CollectableType = (typeof COLLECTABLE_TYPES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

export function isSocialItemType(t: unknown): t is SocialItemType {
  return typeof t === 'string' && (SOCIAL_ITEM_TYPES as readonly string[]).includes(t);
}

export function isCollectableType(t: unknown): t is CollectableType {
  return typeof t === 'string' && (COLLECTABLE_TYPES as readonly string[]).includes(t);
}

/** Public page of an item. `slug` is used for patterns, systems, flows and weekly issues. */
export function itemHref(type: string, id: string, slug?: string | null): string {
  switch (type) {
    case 'pattern':
      return `/p/${slug ?? id}`;
    case 'system':
      return `/s/${slug ?? id}`;
    case 'flow':
      return `/flows/${slug ?? id}`;
    case 'collection':
      return `/collections/${id}`;
    case 'weekly':
      return `/weekly/${slug ?? id}`;
    case 'screen':
    default:
      return `/screens/${id}`;
  }
}

export const ITEM_LABELS: Record<string, string> = {
  screen: 'Screen',
  pattern: 'Pattern',
  system: 'Design system',
  flow: 'Flow',
  collection: 'Collection',
  weekly: 'Weekly breakdown',
  comment: 'Comment',
};

// Comments -----------------------------------------------------------------------------------

export const COMMENT_MAX = 4000;
/** Mirrors guard_comment() in the members migration (DECISIONS D-19). */
export const COMMENT_RATE = { count: 10, perMinutes: 60 } as const;

export function cleanCommentBody(
  raw: unknown,
): { ok: true; body: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'Write a comment first.' };
  const body = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!body) return { ok: false, error: 'Write a comment first.' };
  if (body.length > COMMENT_MAX)
    return { ok: false, error: `Keep it under ${COMMENT_MAX.toLocaleString('en-US')} characters.` };
  return { ok: true, body };
}

export interface CommentRow {
  id: string;
  parentId: string | null;
  createdAt: string | Date;
}

export type ThreadNode<T extends CommentRow> = T & { replies: ThreadNode<T>[]; depth: number };

/**
 * Nest comments by parent, oldest first at every level. A reply whose parent is not visible to
 * the reader (hidden or removed) is lifted to the top level so it is never lost. Depth is capped
 * for layout; deeper replies render at `maxDepth`.
 */
export function buildThread<T extends CommentRow>(
  rows: readonly T[],
  maxDepth = 4,
): ThreadNode<T>[] {
  const t = (r: CommentRow) => new Date(r.createdAt).getTime();
  const sorted = [...rows].sort((a, b) => t(a) - t(b) || a.id.localeCompare(b.id));
  const byId = new Map<string, ThreadNode<T>>();
  for (const r of sorted) byId.set(r.id, { ...r, replies: [], depth: 0 });
  const roots: ThreadNode<T>[] = [];
  for (const r of sorted) {
    const node = byId.get(r.id)!;
    const parent = r.parentId ? byId.get(r.parentId) : undefined;
    if (parent) parent.replies.push(node);
    else roots.push(node);
  }
  const setDepth = (nodes: ThreadNode<T>[], d: number) => {
    for (const n of nodes) {
      n.depth = Math.min(d, maxDepth);
      setDepth(n.replies, d + 1);
    }
  };
  setDepth(roots, 0);
  return roots;
}

export function countThread(nodes: readonly { replies: readonly unknown[] }[]): number {
  let n = 0;
  for (const node of nodes) n += 1 + countThread(node.replies as { replies: unknown[] }[]);
  return n;
}

// Reports ------------------------------------------------------------------------------------

export const REPORT_REASONS = {
  spam: 'Spam or advertising',
  abuse: 'Harassment or a personal attack',
  credit: 'Missing or wrong credit',
  copyright: 'Copyright or takedown',
  other: 'Something else',
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

/** Reason text stored in reports.reason (3 to 1000 characters, checked in SQL too). */
export function reportReasonText(
  reason: unknown,
  note: unknown,
): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof reason !== 'string' || !(reason in REPORT_REASONS)) {
    return { ok: false, error: 'Choose a reason.' };
  }
  const n = typeof note === 'string' ? note.trim().replace(/\s+/g, ' ') : '';
  if (reason === 'other' && n.length < 3) return { ok: false, error: 'Tell us what is wrong.' };
  const text = n ? `${reason}: ${n}` : reason;
  if (text.length > 1000) return { ok: false, error: 'Keep the note under 900 characters.' };
  return { ok: true, text };
}

/** Split a stored reason back into its code and note for the moderation queue. */
export function parseReportReason(text: string): {
  code: ReportReason | null;
  label: string;
  note: string;
} {
  const i = text.indexOf(':');
  const code = (i > 0 ? text.slice(0, i) : text).trim();
  if (code in REPORT_REASONS) {
    return {
      code: code as ReportReason,
      label: REPORT_REASONS[code as ReportReason],
      note: i > 0 ? text.slice(i + 1).trim() : '',
    };
  }
  return { code: null, label: 'Other', note: text };
}

// Feed cursor --------------------------------------------------------------------------------

/**
 * Opaque keyset cursor: the last row's timestamp and id, so pages never skip or repeat. Pass the
 * timestamp as text with microseconds (Postgres precision); a Date only keeps milliseconds.
 */
export function encodeCursor(at: Date | string, id: string): string {
  const ts = typeof at === 'string' ? at : at.toISOString();
  return Buffer.from(`${ts}|${id}`, 'utf8').toString('base64url');
}

const CURSOR_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

export function decodeCursor(raw: unknown): { at: string; id: string } | null {
  if (typeof raw !== 'string' || raw.length > 200 || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  const s = Buffer.from(raw, 'base64url').toString('utf8');
  const [at, id] = s.split('|');
  if (!at || !id || !isUuid(id) || !CURSOR_TS.test(at) || Number.isNaN(Date.parse(at))) return null;
  return { at, id };
}

// Collections --------------------------------------------------------------------------------

export const COLLECTION_TITLE_MAX = 80;
export const COLLECTION_DESCRIPTION_MAX = 280;

export function cleanCollection(input: {
  title: unknown;
  description?: unknown;
  visibility?: unknown;
}):
  | { ok: true; title: string; description: string | null; visibility: 'public' | 'private' }
  | { ok: false; error: string } {
  const title = typeof input.title === 'string' ? input.title.trim().replace(/\s+/g, ' ') : '';
  if (!title) return { ok: false, error: 'Give the collection a title.' };
  if (title.length > COLLECTION_TITLE_MAX)
    return { ok: false, error: `Keep the title under ${COLLECTION_TITLE_MAX} characters.` };
  const d = typeof input.description === 'string' ? input.description.trim() : '';
  if (d.length > COLLECTION_DESCRIPTION_MAX) {
    return {
      ok: false,
      error: `Keep the description under ${COLLECTION_DESCRIPTION_MAX} characters.`,
    };
  }
  const visibility = input.visibility === 'public' ? 'public' : 'private';
  return { ok: true, title, description: d || null, visibility };
}

/** Move one entry from `from` to `to` (clamped). Returns a new array; the input is untouched. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const target = Math.max(0, Math.min(to, out.length - 1));
  const [x] = out.splice(from, 1);
  out.splice(target, 0, x as T);
  return out;
}
