import { systemUrl } from '@1press/community';
import { loadOwnBrand } from '@/lib/community/brand';
import { brandSheetPdf } from '@/lib/community/brandSheet';

export const dynamic = 'force-dynamic';

/** Brand sheet PDF for the owner (P10-04). Others get a 404, same as the page. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const own = await loadOwnBrand(id);
  if (!own?.brand) return new Response('Not found', { status: 404 });
  const pdf = await brandSheetPdf(own.brand, {
    systemUrl: own.row.system ? systemUrl(own.row.system.slug) : undefined,
  });
  const file = `${own.brand.system.slug}-brand-sheet.pdf`;
  return new Response(Buffer.from(pdf), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${file}"`,
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
