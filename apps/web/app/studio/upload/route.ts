import { NextResponse, type NextRequest } from 'next/server';
import { STUDIO_MAX_BYTES } from '@1press/community/studio';
import { asViewer } from '@/lib/community/db';
import { currentUser, isCreator } from '@/lib/community/session';
import {
  createDraft,
  placeholderForUrl,
  publicUrl,
  storeStudioImage,
} from '@/lib/community/studio';

/**
 * POST /studio/upload (multipart): a screenshot file or a public URL plus a title. Creates the
 * creator's draft screen and pattern, then redirects to its editor. A route handler rather than a
 * server action, because screenshots exceed the 1 MB server action body limit.
 */
export async function POST(req: NextRequest) {
  const back = (error: string) =>
    NextResponse.redirect(
      new URL(`/studio/new?error=${encodeURIComponent(error)}`, req.nextUrl.origin),
      303,
    );
  const origin = req.headers.get('origin');
  if (origin && origin !== req.nextUrl.origin)
    return new NextResponse('Forbidden', { status: 403 });
  const user = await currentUser();
  if (!user)
    return NextResponse.redirect(new URL('/signin?next=/studio/new', req.nextUrl.origin), 303);
  if (!isCreator(user))
    return NextResponse.redirect(new URL('/creators/apply', req.nextUrl.origin), 303);
  if (Number(req.headers.get('content-length') ?? 0) > STUDIO_MAX_BYTES + 64 * 1024)
    return back('That file is larger than 8 MB.');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return back('The upload did not arrive. Try again.');
  }
  const title = String(form.get('title') ?? '')
    .trim()
    .slice(0, 120);
  if (title.length < 3) return back('Give the pattern a title of at least 3 characters.');
  const file = form.get('file');
  const rawUrl = String(form.get('url') ?? '').trim();

  let image;
  let pageUrl: string | null = null;
  let hint = title;
  if (file instanceof File && file.size > 0) {
    if (file.size > STUDIO_MAX_BYTES) return back('That file is larger than 8 MB.');
    image = await storeStudioImage(user.id, new Uint8Array(await file.arrayBuffer()));
    if (!image) return back('Upload a PNG, JPEG, WebP or GIF screenshot.');
    hint = `${title} ${file.name}`;
    if (rawUrl) pageUrl = publicUrl(rawUrl);
  } else if (rawUrl) {
    pageUrl = publicUrl(rawUrl);
    if (!pageUrl) return back('Enter a public link that starts with https://');
    image = placeholderForUrl(pageUrl);
    hint = `${title} ${new URL(pageUrl).pathname}`;
  } else {
    return back('Choose a screenshot or paste a link.');
  }

  try {
    const id = await asViewer(user, (sql) =>
      createDraft(sql, user.id, { title, image, pageUrl, hint }),
    );
    return NextResponse.redirect(new URL(`/studio/${id}?created=1`, req.nextUrl.origin), 303);
  } catch (e) {
    const msg =
      e instanceof Error && /handle/.test(e.message)
        ? 'Set a handle on your profile first.'
        : 'Could not save the draft. Try again.';
    return back(msg);
  }
}
