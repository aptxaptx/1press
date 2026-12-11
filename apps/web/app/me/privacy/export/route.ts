import { NextResponse } from 'next/server';
import { asViewer } from '@/lib/community/db';
import { currentUser } from '@/lib/community/session';

/** GDPR export (P9-09): every row stored about the signed-in member, as one JSON download. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in to export your data.' }, { status: 401 });
  const [row] = await asViewer(user, (sql) => sql<{ d: unknown }[]>`select export_my_data() as d`);
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(row?.d ?? {}, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="1press-data-${user.handle ?? 'me'}-${date}.json"`,
      'cache-control': 'no-store',
    },
  });
}
