import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@1press/db';
import { verifyUnsubscribe } from '@1press/community';
import { unsubscribe } from '@1press/community/outbox';
import { unsubscribeSecret } from '@1press/community/unsubscribe-secret';

/**
 * RFC 8058 one-click unsubscribe: mail clients POST "List-Unsubscribe=One-Click" to the URL in the
 * List-Unsubscribe header. The signed token names the person and the kind; no cookie is needed.
 */
export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  const claim = verifyUnsubscribe(token, unsubscribeSecret());
  if (!claim) return new NextResponse('Invalid token', { status: 400 });
  await unsubscribe(db(), claim.userId, claim.kind);
  return new NextResponse('Unsubscribed', { status: 200 });
}

/** A person who opens the header link in a browser gets the confirmation page. */
export function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  return NextResponse.redirect(
    new URL(`/unsubscribe?token=${encodeURIComponent(token)}`, req.nextUrl.origin),
    303,
  );
}
