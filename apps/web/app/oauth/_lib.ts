/**
 * OAuth consent hand-off with the Rust MCP service (P7-01, services/mcp/src/oauth.rs).
 * The service signs the authorization request; this page shows it to the signed-in member and
 * signs an approval naming them. Both use `base64url(json).base64url(hmac-sha256)` with
 * OAUTH_SHARED_SECRET, so neither side trusts query strings it did not sign.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const DEV_SECRET = 'dev-oauth-secret-not-secret';
const APPROVAL_TTL_SECS = 120;

export function oauthSecret(): string | null {
  const s = process.env.OAUTH_SHARED_SECRET;
  if (s) return s;
  return process.env.NODE_ENV === 'production' ? null : DEV_SECRET;
}

/** Public URL of the MCP service; approvals are only ever sent back there. */
export function mcpPublicUrl(): string {
  return (process.env.MCP_PUBLIC_URL || 'http://localhost:3002').replace(/\/+$/, '');
}

const mac = (secret: string, payload: string) =>
  createHmac('sha256', secret).update(payload).digest('base64url');

export function sign(secret: string, value: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${payload}.${mac(secret, payload)}`;
}

export function verify(
  secret: string,
  token: string,
  now = Date.now(),
): Record<string, unknown> | null {
  const [payload, got] = token.split('.');
  if (!payload || !got) return null;
  const want = Buffer.from(mac(secret, payload));
  const have = Buffer.from(got);
  if (want.length !== have.length || !timingSafeEqual(want, have)) return null;
  try {
    const v = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    return typeof v.exp === 'number' && v.exp * 1000 > now ? v : null;
  } catch {
    return null;
  }
}

export interface ConsentRequest {
  clientName: string;
  redirectHost: string;
  scope: string;
}

/** Read a signed authorization request; null when forged, expired or not a request. */
export function readRequest(secret: string, token: string): ConsentRequest | null {
  const v = verify(secret, token);
  if (!v || v.typ !== 'req') return null;
  let redirectHost = '';
  try {
    const u = new URL(String(v.redirect_uri));
    redirectHost = u.host || `${u.protocol}//`;
  } catch {
    return null;
  }
  return {
    clientName: String(v.client_name ?? 'An app').slice(0, 80),
    redirectHost,
    scope: String(v.scope ?? 'read'),
  };
}

/** The URL the browser goes to after Allow or Deny. */
export function approvalUrl(
  secret: string,
  request: string,
  decision: { userId: string } | { denied: true },
  now = Date.now(),
): string {
  const exp = Math.floor(now / 1000) + APPROVAL_TTL_SECS;
  const body =
    'userId' in decision
      ? { typ: 'approval', request, user_id: decision.userId, exp }
      : { typ: 'approval', request, denied: true, exp };
  const u = new URL(`${mcpPublicUrl()}/oauth/approve`);
  u.searchParams.set('approval', sign(secret, body));
  return u.toString();
}
