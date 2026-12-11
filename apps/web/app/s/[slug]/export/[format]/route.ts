import { NextResponse } from 'next/server';
import { exportSystem, isExportFormat } from '@1press/community';
import { asViewer } from '@/lib/community/db';
import { currentUser } from '@/lib/community/session';
import { currentVersion, systemBySlug, toDesignSystem } from '@/lib/community/systems';

export const dynamic = 'force-dynamic';

/** Download one export of the current version. Logs a pull with source export and the version. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; format: string }> },
) {
  const { slug, format } = await params;
  if (!isExportFormat(format)) return new NextResponse('Unknown format', { status: 404 });
  const viewer = await currentUser();
  const out = await asViewer(viewer, async (sql) => {
    const row = await systemBySlug(sql, slug);
    if (!row) return null;
    const v = await currentVersion(sql, row);
    if (!v) return null;
    const file = exportSystem(toDesignSystem(row, v), format);
    await sql`select log_system_pull(${row.id}, 'export', 'web', ${v.id})`;
    return file;
  });
  if (!out) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(out.body, {
    headers: {
      'content-type': `${out.mime}; charset=utf-8`,
      'content-disposition': `attachment; filename="${out.filename.replace(/"/g, '')}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
