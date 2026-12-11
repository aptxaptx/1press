/**
 * robots.txt parsing and matching (RFC 9309 semantics).
 * - Groups are selected by product token (case-insensitive); our token is "1pressExplorer".
 *   All groups naming our token are merged; if none match, the "*" groups apply.
 * - The longest matching rule wins; on a tie Allow wins. `*` matches any run, a trailing `$`
 *   anchors the end. An empty Disallow allows everything. /robots.txt itself is always allowed.
 */
export const ROBOTS_AGENT = '1pressExplorer';

export interface RobotsRule {
  allow: boolean;
  pattern: string;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
  crawlDelay: number | null;
}

export interface Robots {
  groups: RobotsGroup[];
  sitemaps: string[];
}

export function parseRobots(text: string): Robots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;

  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = (rawLine.split('#')[0] ?? '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    if (key === 'sitemap') {
      if (value) sitemaps.push(value);
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === 'allow' || key === 'disallow') {
      if (key === 'disallow' && value === '') continue;
      current.rules.push({ allow: key === 'allow', pattern: value });
    } else if (key === 'crawl-delay') {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }
  return { groups, sitemaps };
}

/** Product token of a user agent string: "1pressExplorer/0.1 (...)" -> "1pressexplorer". */
function productToken(userAgent: string): string {
  return (userAgent.trim().split(/[\s/]/)[0] ?? '').toLowerCase();
}

/** The merged rules and crawl delay that apply to a user agent. */
export function groupFor(
  robots: Robots,
  userAgent: string = ROBOTS_AGENT,
): { rules: RobotsRule[]; crawlDelay: number | null } {
  const token = productToken(userAgent);
  let matched = robots.groups.filter((g) => g.agents.some((a) => a !== '*' && a === token));
  if (matched.length === 0) matched = robots.groups.filter((g) => g.agents.includes('*'));
  const rules = matched.flatMap((g) => g.rules);
  const delays = matched.map((g) => g.crawlDelay).filter((d): d is number => d !== null);
  return { rules, crawlDelay: delays.length ? Math.max(...delays) : null };
}

function patternToRegExp(pattern: string): RegExp {
  let p = pattern;
  const anchored = p.endsWith('$');
  if (anchored) p = p.slice(0, -1);
  const body = p
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

/** Normalize percent-encoding case so /a%2fb and /a%2Fb compare equal. */
function normPath(p: string): string {
  return p.replace(/%[0-9a-f]{2}/gi, (m) => m.toUpperCase());
}

/** Whether `path` (path plus query) may be fetched by `userAgent`. */
export function isAllowed(robotsTxt: string | Robots, userAgent: string, path: string): boolean {
  const robots = typeof robotsTxt === 'string' ? parseRobots(robotsTxt) : robotsTxt;
  const target = normPath(path.startsWith('/') ? path : '/' + path);
  if (target === '/robots.txt') return true;
  const { rules } = groupFor(robots, userAgent);
  let best: RobotsRule | null = null;
  let bestLen = -1;
  for (const rule of rules) {
    if (!patternToRegExp(normPath(rule.pattern)).test(target)) continue;
    const len = rule.pattern.length;
    if (len > bestLen || (len === bestLen && rule.allow && best && !best.allow)) {
      best = rule;
      bestLen = len;
    }
  }
  return best ? best.allow : true;
}

/** Text fetcher used by the cache; status 0 means a network failure. */
export type RobotsFetcher = (url: string) => Promise<{ status: number; body: string }>;

interface CacheEntry {
  robots: Robots | 'allow-all' | 'disallow-all';
  expires: number;
}

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/**
 * Per-origin robots.txt cache. 2xx is parsed and kept 24h; 4xx means no restrictions (24h);
 * 5xx or a network error means disallow all, retried after 1h (RFC 9309 2.3.1).
 */
export class RobotsCache {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(
    private readonly fetcher: RobotsFetcher,
    private readonly now: () => number = Date.now,
  ) {}

  private async entry(origin: string): Promise<CacheEntry> {
    const hit = this.entries.get(origin);
    if (hit && hit.expires > this.now()) return hit;
    let entry: CacheEntry;
    try {
      const res = await this.fetcher(`${origin}/robots.txt`);
      if (res.status >= 200 && res.status < 300)
        entry = { robots: parseRobots(res.body), expires: this.now() + DAY };
      else if (res.status >= 400 && res.status < 500)
        entry = { robots: 'allow-all', expires: this.now() + DAY };
      else entry = { robots: 'disallow-all', expires: this.now() + HOUR };
    } catch {
      entry = { robots: 'disallow-all', expires: this.now() + HOUR };
    }
    this.entries.set(origin, entry);
    return entry;
  }

  async isAllowed(url: string | URL, userAgent: string = ROBOTS_AGENT): Promise<boolean> {
    const u = new URL(String(url));
    const { robots } = await this.entry(u.origin);
    if (robots === 'allow-all') return true;
    if (robots === 'disallow-all') return u.pathname === '/robots.txt';
    return isAllowed(robots, userAgent, u.pathname + u.search);
  }

  /** Crawl-delay in seconds for our agent, if the site sets one. */
  async crawlDelay(url: string | URL, userAgent: string = ROBOTS_AGENT): Promise<number | null> {
    const { robots } = await this.entry(new URL(String(url)).origin);
    return typeof robots === 'string' ? null : groupFor(robots, userAgent).crawlDelay;
  }

  async sitemaps(url: string | URL): Promise<string[]> {
    const { robots } = await this.entry(new URL(String(url)).origin);
    return typeof robots === 'string' ? [] : robots.sitemaps;
  }

  clear(): void {
    this.entries.clear();
  }
}
