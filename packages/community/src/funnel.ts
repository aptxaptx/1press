/**
 * Product funnel events (P9-09, CLAUDE.md section 27): visit, search or press, pattern view, pull,
 * sign-up, week-2 return. A closed schema: unknown events, unknown props or wrong types are
 * rejected, so nothing personal slips into analytics by accident (no emails, no free text).
 */

type PropType = 'string' | 'number' | 'boolean';
interface PropSpec {
  type: PropType;
  required?: boolean;
  values?: readonly string[];
}

export const FUNNEL_EVENTS = {
  visit: { path: { type: 'string', required: true }, referrer_host: { type: 'string' } },
  search: {
    query_length: { type: 'number', required: true },
    results: { type: 'number', required: true },
    has_filters: { type: 'boolean' },
  },
  press: { taste: { type: 'string', required: true }, cached: { type: 'boolean' } },
  pattern_view: { pattern_id: { type: 'string', required: true } },
  pull: {
    item_type: { type: 'string', required: true, values: ['screen', 'pattern', 'system', 'flow'] },
    item_id: { type: 'string', required: true },
    source: { type: 'string', required: true, values: ['copy', 'mcp', 'api', 'export', 'ai_app'] },
  },
  sign_up: { method: { type: 'string', required: true, values: ['email', 'google', 'github'] } },
  week2_return: { days_since_signup: { type: 'number', required: true } },
} as const satisfies Record<string, Record<string, PropSpec>>;

export type FunnelEvent = keyof typeof FUNNEL_EVENTS;
export const FUNNEL_ORDER: FunnelEvent[] = [
  'visit',
  'search',
  'press',
  'pattern_view',
  'pull',
  'sign_up',
  'week2_return',
];

type ValueOf<S> = S extends { values: readonly (infer V)[] }
  ? V
  : S extends { type: 'number' }
    ? number
    : S extends { type: 'boolean' }
      ? boolean
      : string;
type Req<P> = { [K in keyof P as P[K] extends { required: true } ? K : never]: ValueOf<P[K]> };
type Opt<P> = { [K in keyof P as P[K] extends { required: true } ? never : K]?: ValueOf<P[K]> };
export type FunnelProps<E extends FunnelEvent> = Req<(typeof FUNNEL_EVENTS)[E]> &
  Opt<(typeof FUNNEL_EVENTS)[E]>;

export type Validation =
  | { ok: true; event: FunnelEvent; props: Record<string, string | number | boolean> }
  | { ok: false; error: string };

export function isFunnelEvent(e: string): e is FunnelEvent {
  return Object.prototype.hasOwnProperty.call(FUNNEL_EVENTS, e);
}

const MAX_STRING = 200;

/** Validate an event against the schema. Strings are capped and may not look like an email. */
export function validateFunnelEvent(
  event: string,
  props: Record<string, unknown> = {},
): Validation {
  if (!isFunnelEvent(event)) return { ok: false, error: `unknown event: ${event}` };
  const spec = FUNNEL_EVENTS[event] as Record<string, PropSpec>;
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props)) {
    const s = spec[key];
    if (!s) return { ok: false, error: `unknown prop for ${event}: ${key}` };
    if (value === undefined) continue;
    if (typeof value !== s.type) return { ok: false, error: `${event}.${key} must be a ${s.type}` };
    if (s.type === 'number' && !Number.isFinite(value)) {
      return { ok: false, error: `${event}.${key} must be finite` };
    }
    if (s.type === 'string') {
      const str = value as string;
      if (str.length > MAX_STRING) return { ok: false, error: `${event}.${key} is too long` };
      if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(str)) {
        return { ok: false, error: `${event}.${key} looks like an email` };
      }
      if (s.values && !s.values.includes(str)) {
        return { ok: false, error: `${event}.${key} must be one of ${s.values.join(', ')}` };
      }
    }
    out[key] = value as string | number | boolean;
  }
  for (const [key, s] of Object.entries(spec)) {
    if (s.required && !(key in out)) return { ok: false, error: `${event}.${key} is required` };
  }
  return { ok: true, event, props: out };
}

/** Whether analytics may run: a key is configured, the visitor did not opt out and DNT is off. */
export function analyticsAllowed(opts: {
  key: string | undefined;
  optOutCookie: string | undefined;
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}): boolean {
  if (!opts.key) return false;
  if (opts.optOutCookie === 'off') return false;
  if (opts.doNotTrack === '1' || opts.doNotTrack === 'yes') return false;
  if (opts.globalPrivacyControl) return false;
  return true;
}
