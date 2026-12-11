import { loadOwnBrand } from '@/lib/community/brand';

export const dynamic = 'force-dynamic';

/** One logo concept as a standalone monochrome SVG file, e.g. /brand/<id>/logo/wordmark.svg. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; file: string }> },
) {
  const { id, file } = await params;
  const logoId = file.replace(/\.svg$/, '');
  const own = await loadOwnBrand(id);
  const logo = own?.brand?.logos.find((l) => l.id === logoId);
  if (!own?.brand || !logo) return new Response('Not found', { status: 404 });
  const name = `${own.brand.system.slug}-${logo.id}.svg`;
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${logo.svg}\n`, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
