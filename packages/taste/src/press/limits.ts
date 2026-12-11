/**
 * Press limits, cache keys and the global AI budget (CLAUDE.md sections 12, 33 and 39).
 * Pure functions; the web app and workers read counts from the database and ask these.
 */
import { createHash } from 'node:crypto';

/** Free presses per UTC day (section 39). */
export const PRESS_LIMITS = { anonymous: 3, member: 10 } as const;

/** Global daily AI budget default in cents; override with PRESS_AI_BUDGET_CENTS. */
export const DEFAULT_DAILY_AI_BUDGET_CENTS = 2000;
export const BUDGET_ALERT_RATIO = 0.8;

/** Estimated cost of one live AI press (Opus reprint + review), used before spending. */
export const EST_PRESS_COST_CENTS = 12;

export interface LimitInput {
  isMember: boolean;
  /** Presses already started today by this visitor or member (cache hits excluded). */
  usedToday: number;
}

export interface LimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Why it is blocked: anonymous visitors get a sign-up offer, members wait until tomorrow. */
  reason: null | 'signup' | 'tomorrow';
  /** Seconds until the UTC day resets. */
  resetsIn: number;
}

export function secondsUntilUtcMidnight(now: Date = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(0, Math.round((next - now.getTime()) / 1000));
}

export function startOfUtcDay(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function checkPressLimit(input: LimitInput, now: Date = new Date()): LimitDecision {
  const limit = input.isMember ? PRESS_LIMITS.member : PRESS_LIMITS.anonymous;
  const used = Math.max(0, Math.floor(input.usedToday));
  const remaining = Math.max(0, limit - used);
  const allowed = remaining > 0;
  return {
    allowed,
    limit,
    remaining,
    reason: allowed ? null : input.isMember ? 'tomorrow' : 'signup',
    resetsIn: secondsUntilUtcMidnight(now),
  };
}

export type BudgetMode = 'live' | 'fallback';

export interface BudgetState {
  mode: BudgetMode;
  spentCents: number;
  budgetCents: number;
  ratio: number;
  /** True once spend crosses 80% of the daily budget: raise the alert once per day. */
  alert: boolean;
}

/**
 * Decide whether the next press may call the AI. Falls back to cached or rule-only results when
 * the next press would cross the budget, or when there is no AI key.
 */
export function budgetState(
  spentCents: number,
  budgetCents = DEFAULT_DAILY_AI_BUDGET_CENTS,
  hasKey = true,
  nextCostCents = EST_PRESS_COST_CENTS,
): BudgetState {
  const budget = Math.max(0, budgetCents);
  const ratio = budget === 0 ? 1 : spentCents / budget;
  const mode: BudgetMode = hasKey && spentCents + nextCostCents <= budget ? 'live' : 'fallback';
  return { mode, spentCents, budgetCents: budget, ratio, alert: ratio >= BUDGET_ALERT_RATIO };
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Daily-rotating hashed visitor id (D-20): raw IPs and cookie ids are never stored. The secret
 * comes from the server (PRESS_HASH_SECRET or the session secret).
 */
export function visitorHash(
  kind: 'ip' | 'cookie',
  value: string,
  secret: string,
  now: Date = new Date(),
): string {
  const day = startOfUtcDay(now).toISOString().slice(0, 10);
  return sha(`${kind}:${value}:${day}:${secret}`).slice(0, 32);
}

/** Normalize a URL for caching: lowercase host, no hash, no trailing slash, sorted query, no tracking params. */
export function normalizePressUrl(raw: string): string {
  const u = new URL(raw.trim());
  u.hash = '';
  u.hostname = u.hostname.toLowerCase();
  if ((u.protocol === 'https:' && u.port === '443') || (u.protocol === 'http:' && u.port === '80'))
    u.port = '';
  const params = [...u.searchParams.entries()]
    .filter(([k]) => !/^(utm_|fbclid|gclid|ref$|mc_)/i.test(k))
    .sort(([a], [b]) => a.localeCompare(b));
  u.search = '';
  for (const [k, v] of params) u.searchParams.append(k, v);
  if (u.pathname.length > 1 && u.pathname.endsWith('/'))
    u.pathname = u.pathname.replace(/\/+$/, '');
  return u.toString();
}

/** Cache key for a press input: URL or upload bytes. Cache rows match on (input_hash, taste_id). */
export function pressInputHash(input: { url: string } | { bytes: Uint8Array }): string {
  if ('url' in input) return 'u_' + sha(normalizePressUrl(input.url)).slice(0, 40);
  return 'f_' + createHash('sha256').update(input.bytes).digest('hex').slice(0, 40);
}

/** How long a cached press is reused, in hours. */
export const PRESS_CACHE_HOURS = 24 * 7;
