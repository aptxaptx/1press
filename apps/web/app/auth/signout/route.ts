import { NextResponse, type NextRequest } from 'next/server';
import { endSession } from '@/lib/auth';

/** POST only, so a link or prefetch can never sign someone out. */
export async function POST(req: NextRequest) {
  await endSession();
  return NextResponse.redirect(new URL('/', req.nextUrl.origin), 303);
}
