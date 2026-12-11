/** POST /oauth/consent/decide: Allow or Cancel from the consent page; sends the browser back to the MCP service. */
import { getViewer } from '@/lib/press/viewer';
import { approvalUrl, oauthSecret, readRequest } from '../../_lib';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = oauthSecret();
  if (!secret) return new Response('OAuth is not configured.', { status: 503 });
  // Same-origin form posts only.
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) {
    return new Response('Cross-site request refused.', { status: 403 });
  }
  const form = await req.formData();
  const request = String(form.get('request') ?? '');
  if (!readRequest(secret, request)) {
    return Response.redirect(new URL('/oauth/consent', req.url), 303);
  }
  if (form.get('decision') !== 'allow') {
    return Response.redirect(approvalUrl(secret, request, { denied: true }), 303);
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    const back = new URL('/oauth/consent', req.url);
    back.searchParams.set('request', request);
    return Response.redirect(back, 303);
  }
  return Response.redirect(approvalUrl(secret, request, { userId: viewer.userId }), 303);
}
