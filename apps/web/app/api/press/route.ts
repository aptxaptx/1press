/**
 * POST /api/press: start a press from a URL or a screenshot.
 * JSON callers (the press form) get { id, status, cached, remaining }; plain form posts without
 * JavaScript are redirected to the result page, or back to /press with the reason.
 */
import { SURPRISE_ID } from '@1press/taste/press/index';
import { checkPressLimit, pressInputHash } from '@1press/taste/press/limits';
import type { NextRequest } from 'next/server';
import { LIMIT_COPY } from '@/lib/press/copy';
import { putMedia } from '@/lib/press/storage';
import { copyFromCache, countPressesToday, createPress } from '@/lib/press/store';
import { isValidTasteInput } from '@/lib/press/tastes';
import { checkPressUrl, checkUpload } from '@/lib/press/validate';
import { getViewer } from '@/lib/press/viewer';
import { getVisitor } from '@/lib/press/visitor';

function reply(req: NextRequest, status: number, body: Record<string, unknown>, back?: string) {
  const wantsJson = (req.headers.get('accept') ?? '').includes('application/json');
  if (wantsJson) return Response.json(body, { status });
  const to = new URL(back ?? '/press', req.nextUrl.origin);
  return Response.redirect(to, 303);
}

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply(req, 400, { error: 'input', message: 'Send a link or a screenshot.' });
  }
  const tasteId = String(form.get('taste') ?? SURPRISE_ID);
  const rawUrl = String(form.get('url') ?? '').trim();
  const file = form.get('file');
  const hasFile = file instanceof File && file.size > 0;
  const back = (reason: string) =>
    `/press?error=${encodeURIComponent(reason)}&taste=${encodeURIComponent(tasteId)}&url=${encodeURIComponent(rawUrl)}`;

  if (!(await isValidTasteInput(tasteId))) {
    const message = 'Pick a taste to press with.';
    return reply(req, 400, { error: 'taste', field: 'taste', message }, back(message));
  }

  const viewer = await getViewer();
  const visitor = await getVisitor({ create: true });
  const wantPrivate = viewer.isMember && form.get('private') === 'on';

  let inputUrl: string | null = null;
  let bytes: Uint8Array | null = null;
  let ext = 'png';
  if (hasFile) {
    bytes = new Uint8Array(await (file as File).arrayBuffer());
    const check = checkUpload(bytes);
    if (!check.ok)
      return reply(
        req,
        400,
        { error: 'file', field: 'file', message: check.error },
        back(check.error),
      );
    ext = check.kind.ext;
  } else {
    const check = checkPressUrl(rawUrl);
    if (!check.ok)
      return reply(
        req,
        400,
        { error: 'url', field: 'url', message: check.error },
        back(check.error),
      );
    inputUrl = check.url;
  }

  const inputHash = bytes ? pressInputHash({ bytes }) : pressInputHash({ url: inputUrl! });
  const base = {
    viewer,
    visitor,
    inputKind: bytes ? ('upload' as const) : ('url' as const),
    inputUrl,
    uploadUrl: bytes ? `press/uploads/${inputHash}.${ext}` : null,
    inputHash,
    tasteId,
    public: !wantPrivate,
  };

  // Cache hits are free and do not count against the daily limit (D-press-03).
  const used = await countPressesToday(viewer, visitor);
  const decision = checkPressLimit({ isMember: viewer.isMember, usedToday: used });
  if (tasteId !== SURPRISE_ID) {
    const cachedId = await copyFromCache(base);
    if (cachedId)
      return reply(
        req,
        201,
        { id: cachedId, status: 'done', cached: true, remaining: decision.remaining },
        `/r/${cachedId}`,
      );
  }

  if (!decision.allowed) {
    const reason = decision.reason ?? 'signup';
    return reply(
      req,
      429,
      { error: 'limit', reason, message: LIMIT_COPY[reason], resetsIn: decision.resetsIn },
      `/press?limit=${reason}`,
    );
  }

  if (bytes) await putMedia(base.uploadUrl!, bytes);
  const id = await createPress(base);
  return reply(
    req,
    201,
    { id, status: 'queued', cached: false, remaining: decision.remaining - 1 },
    `/r/${id}`,
  );
}
