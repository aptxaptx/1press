/** POST /me/workspace/active: make a system the member's active one (or clear it). */
import { canActivate, setActive, workspaceUserId } from '../_data';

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response('Cross-site request refused.', { status: 403 });
  const userId = await workspaceUserId();
  if (!userId) return seeOther('/signin?next=/me/workspace');
  const form = await req.formData();
  const raw = String(form.get('system') ?? '');
  const back = new URLSearchParams();
  if (raw === 'none') {
    await setActive(userId, null);
    back.set('done', 'cleared');
  } else if (UUID.test(raw) && (await canActivate(userId, raw))) {
    await setActive(userId, raw);
    back.set('done', 'active');
  } else {
    back.set('error', 'system');
  }
  return seeOther(`/me/workspace?${back}`);
}
