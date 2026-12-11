import { exportSystem, isExportFormat, type DesignSystem } from '@1press/community';
import { loadOwnBrand } from '@/lib/community/brand';

export const dynamic = 'force-dynamic';

/**
 * Export the brand's design system in any format (P10-04). Uses the latest refinements; once the
 * brand is shipped the credit line links to its system page and carries the shipped version.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; format: string }> },
) {
  const { id, format } = await params;
  if (!isExportFormat(format)) return new Response('Unknown format', { status: 404 });
  const own = await loadOwnBrand(id);
  if (!own?.brand) return new Response('Not found', { status: 404 });
  const sys: DesignSystem = own.row.system
    ? { ...own.brand.system, slug: own.row.system.slug, version: own.row.system.version ?? 1 }
    : own.brand.system;
  const file = exportSystem(sys, format);
  return new Response(file.body, {
    headers: {
      'content-type': `${file.mime}; charset=utf-8`,
      'content-disposition': `attachment; filename="${file.filename}"`,
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
