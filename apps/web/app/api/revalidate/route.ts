import { revalidatePath } from 'next/cache';
import { verifyRevalidate, type RevalidateBody } from '@1press/db/revalidate';

/**
 * Signed revalidation (P5-09): workers POST what changed, and every page that shows it is
 * rebuilt on its next request. Body: { apps?, patterns?, screens?, paths? } (slugs and ids).
 */
const SLUG = /^[a-z0-9-]{1,80}$/;
const UUID = /^[0-9a-f-]{36}$/i;

/** Dynamic routes whose lists depend on library content. */
const LIST_ROUTES = [
  '/examples/[type]',
  '/examples/[type]/[category]',
  '/ui-elements/[element]',
  '/flows/type/[flowType]',
  '/compare/[pair]',
  '/sitemap/[file]',
] as const;

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET ?? '';
  const text = await req.text();
  if (
    text.length > 64_000 ||
    !verifyRevalidate(
      secret,
      text,
      req.headers.get('x-1press-timestamp'),
      req.headers.get('x-1press-signature'),
    )
  )
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  let body: RevalidateBody;
  try {
    body = JSON.parse(text) as RevalidateBody;
  } catch {
    return Response.json({ error: 'bad json' }, { status: 400 });
  }
  const paths = new Set<string>();
  for (const a of (body.apps ?? []).filter((s) => SLUG.test(s))) {
    paths.add(`/a/${a}`);
    paths.add(`/a/${a}/history`);
  }
  for (const p of (body.patterns ?? []).filter((s) => SLUG.test(s))) paths.add(`/p/${p}`);
  for (const s of (body.screens ?? []).filter((x) => UUID.test(x))) paths.add(`/screens/${s}`);
  for (const p of (body.paths ?? []).filter((x) => /^\/[a-z0-9/_\-[\]@.]*$/i.test(x))) paths.add(p);
  const changedLibrary = paths.size > 0;
  if (changedLibrary) for (const p of ['/', '/library', '/sitemap.xml']) paths.add(p);
  for (const p of paths) revalidatePath(p);
  if (changedLibrary) for (const r of LIST_ROUTES) revalidatePath(r, 'page');
  return Response.json({
    revalidated: [...paths].sort(),
    routes: changedLibrary ? LIST_ROUTES : [],
  });
}
