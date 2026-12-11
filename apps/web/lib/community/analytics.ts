/**
 * Cookie-light product analytics (P9-09, CLAUDE.md sections 27 and 32). Client-side only.
 *
 * - Off unless NEXT_PUBLIC_POSTHOG_KEY is set; in development without a key, events go to the
 *   console (docs/SETUP.md).
 * - No cookies and no local storage: the anonymous id lives in memory for one page session
 *   (PostHog "memory" persistence), and person profiles are not created.
 * - Honors the visitor's opt-out cookie (set on /me/privacy), Do Not Track and Global Privacy Control.
 * - Every event is checked against the closed funnel schema in @1press/community/funnel, so no
 *   free text or emails can be sent.
 */
import {
  analyticsAllowed,
  validateFunnelEvent,
  type FunnelEvent,
  type FunnelProps,
} from '@1press/community/funnel';

export const OPT_OUT_COOKIE = 'op_analytics';
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = (process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com').replace(
  /\/+$/,
  '',
);

let distinctId: string | null = null;
function anonId(): string {
  distinctId ??=
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : String(Math.random()).slice(2);
  return distinctId;
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}

export function analyticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return analyticsAllowed({
    key: KEY,
    optOutCookie: readCookie(OPT_OUT_COOKIE),
    doNotTrack: nav.doNotTrack,
    globalPrivacyControl: nav.globalPrivacyControl,
  });
}

/** Send one funnel event. Returns false when it was dropped (invalid, disabled or opted out). */
export function track<E extends FunnelEvent>(event: E, props: FunnelProps<E>): boolean {
  if (typeof window === 'undefined') return false;
  const v = validateFunnelEvent(event, props as Record<string, unknown>);
  if (!v.ok) {
    if (process.env.NODE_ENV !== 'production') console.warn(`[analytics] dropped: ${v.error}`);
    return false;
  }
  if (!KEY) {
    if (process.env.NODE_ENV !== 'production') console.debug('[analytics]', v.event, v.props);
    return false;
  }
  if (!analyticsEnabled()) return false;
  const body = JSON.stringify({
    api_key: KEY,
    event: v.event,
    distinct_id: anonId(),
    properties: { ...v.props, $process_person_profile: false, $lib: '1press-web' },
    timestamp: new Date().toISOString(),
  });
  try {
    void fetch(`${HOST}/i/v0/e/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined);
  } catch {
    return false;
  }
  return true;
}

/** Opt out or back in on this device. The cookie is functional: it stores only "off". */
export function setAnalyticsOptOut(off: boolean) {
  const maxAge = off ? 60 * 60 * 24 * 365 : 0;
  document.cookie = `${OPT_OUT_COOKIE}=${off ? 'off' : ''}; Max-Age=${maxAge}; Path=/; SameSite=Lax`;
}
