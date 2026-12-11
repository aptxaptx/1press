/** POST /oauth/consent/decide: Allow or Cancel from the consent page; sends the browser back to the MCP service. */
import { getViewer } from '@/lib/press/viewer';
import { approvalUrl, oauthSecret, readRequest } from '../../_lib';

export const dynamic = 'force-dynamic';

/** Same-origin form posts only: the Origin header, when sent, must name this host. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** 303 to a path on this site; relative, so it works behind any proxy or host name. */
const seeOther = (location: string) => new Response(null, { status: 303, headers: { location } });

export async function POST(req: Request) {
  const secret = oauthSecret();
  if (!secret) return new Response('OAuth is not configured.', { status: 503 });
  if (!sameOrigin(req)) return new Response('Cross-site request refused.', { status: 403 });
  const form = await req.formData();
  const request = String(form.get('request') ?? '');
  if (!readRequest(secret, request)) {
    return seeOther('/oauth/consent');
  }
  if (form.get('decision') !== 'allow') {
    return Response.redirect(approvalUrl(secret, request, { denied: true }), 303);
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return seeOther(`/oauth/consent?request=${encodeURIComponent(request)}`);
  }
  return Response.redirect(approvalUrl(secret, request, { userId: viewer.userId }), 303);
}
