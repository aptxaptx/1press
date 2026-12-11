/** POST /api/mcp/check: internal taste checker for the Rust MCP service. See handler.ts. */
import { authorized, handleCheck, type CheckBody } from './handler';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ok = authorized(
    req.headers.get('authorization'),
    process.env.INTERNAL_API_TOKEN,
    process.env.NODE_ENV === 'production',
  );
  if (!ok) return Response.json({ error: 'unauthorized' }, { status: 401 });
  let body: CheckBody;
  try {
    body = (await req.json()) as CheckBody;
  } catch {
    return Response.json({ error: 'Send JSON: { code, filename?, roast? }.' }, { status: 400 });
  }
  const r = handleCheck(body);
  return Response.json(r.body, { status: r.status, headers: { 'cache-control': 'no-store' } });
}
