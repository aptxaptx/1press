import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { canViewTimemachine, timemachineDir } from '@/lib/timemachine/load';
import { isMediaPath } from '@/lib/timemachine/parse';

/** Frame PNGs and step WebPs from the repo's timemachine/ folder. Images never change. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  if (!isMediaPath(parts) || !(await canViewTimemachine()))
    return new NextResponse('Not found', { status: 404 });
  const root = timemachineDir();
  const file = path.resolve(root, ...parts);
  if (!file.startsWith(root + path.sep)) return new NextResponse('Not found', { status: 404 });
  try {
    const body = await readFile(file);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        'content-type': file.endsWith('.png') ? 'image/png' : 'image/webp',
        'cache-control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }
}
