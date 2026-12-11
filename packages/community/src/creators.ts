/** Creator program rules (CLAUDE.md section 15). */

export const FOUNDING_LIMIT = 100;

/** Founding number for the next creator, or null once the first 100 are taken. Mirrors grant_creator(). */
export function nextFoundingNumber(maxTaken: number | null | undefined): number | null {
  const next = (maxTaken ?? 0) + 1;
  return next <= FOUNDING_LIMIT ? next : null;
}

export type Badge =
  'founding' | 'pulled_100' | 'pulled_1000' | 'pulled_10000' | 'featured' | 'curator';

export const BADGE_LABELS: Record<Badge, string> = {
  founding: 'Founding creator',
  pulled_100: '100 pulls',
  pulled_1000: '1,000 pulls',
  pulled_10000: '10,000 pulls',
  featured: 'Featured',
  curator: 'Curator',
};

/** Pull milestones that earn a badge and a notification. */
export const PULL_MILESTONES = [100, 1000, 10000] as const;

/** Milestones crossed when a creator's total goes from `before` to `after` pulls. */
export function crossedMilestones(before: number, after: number): number[] {
  return PULL_MILESTONES.filter((m) => before < m && after >= m);
}

/** Badges earned from pull totals plus stored badges, in display order. */
export function badgesFor(stored: readonly string[], pulls: number): Badge[] {
  const out = new Set<Badge>();
  for (const b of stored) if (b in BADGE_LABELS) out.add(b as Badge);
  if (pulls >= 100) out.add('pulled_100');
  if (pulls >= 1000) out.add('pulled_1000');
  if (pulls >= 10000) out.add('pulled_10000');
  const order = Object.keys(BADGE_LABELS) as Badge[];
  const list = order.filter((b) => out.has(b));
  // Show only the highest pull badge.
  const pullBadges = list.filter((b) => b.startsWith('pulled_'));
  return list.filter((b) => !b.startsWith('pulled_') || b === pullBadges[pullBadges.length - 1]);
}

/** "Pulled 12,400 times on 1press" (section 26). */
export function pullLine(pulls: number): string {
  return `Pulled ${pulls.toLocaleString('en-US')} ${pulls === 1 ? 'time' : 'times'} on 1press`;
}

export const HANDLE_RE = /^[a-z0-9_]{2,30}$/;

export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@/, '').toLowerCase();
}

/** Profile URL. Profiles render at /@handle (rewritten to /u/handle, D-community-01). */
export function profileHref(handle: string): string {
  return `/@${handle}`;
}

export interface ProfileLink {
  label: string;
  url: string;
}

/** Keep only http(s) links with a short label; drop the rest. */
export function cleanLinks(input: unknown): ProfileLink[] {
  if (!Array.isArray(input)) return [];
  const out: ProfileLink[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const { label, url } = item as Record<string, unknown>;
    if (typeof url !== 'string') continue;
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
      const l =
        typeof label === 'string' && label.trim()
          ? label.trim().slice(0, 40)
          : u.hostname.replace(/^www\./, '');
      out.push({ label: l, url: u.toString() });
    } catch {
      continue;
    }
    if (out.length >= 6) break;
  }
  return out;
}

/** "1 follower", "2 followers", "1,200 pulls". */
export function countLabel(n: number, singular: string, plural = `${singular}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? singular : plural}`;
}
