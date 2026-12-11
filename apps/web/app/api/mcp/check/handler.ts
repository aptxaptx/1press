/**
 * Internal taste checker for the Rust MCP service (P2-10): the same engine as /check
 * (packages/tools/src/check), so check_taste in Claude, ChatGPT or Cursor scores code exactly
 * like the site. Called server to server with INTERNAL_API_TOKEN; pasted code is never stored.
 */
import { timingSafeEqual } from 'node:crypto';
import { checkCode } from '@1press/tools/check/score';
import { fixPrompt } from '@1press/tools/check/prompt';
import { roast as roastOf } from '@1press/tools/check/roast';

export const MAX_CODE = 200_000;

export interface CheckBody {
  code?: unknown;
  filename?: unknown;
  roast?: unknown;
}

export type Reply = { status: number; body: Record<string, unknown> };

/** True when the bearer token matches. Without a configured token only non-production allows calls. */
export function authorized(
  header: string | null,
  token: string | undefined,
  production: boolean,
): boolean {
  if (!token) return !production;
  const got = (header ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(got);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function handleCheck(body: CheckBody): Reply {
  const code = typeof body.code === 'string' ? body.code : '';
  if (!code.trim()) return { status: 400, body: { error: 'Paste some UI code to check.' } };
  if (code.length > MAX_CODE)
    return { status: 413, body: { error: 'Check one screen or component at a time.' } };
  const filename = typeof body.filename === 'string' ? body.filename.slice(0, 200) : undefined;
  const { result } = checkCode(code, filename);
  return {
    status: 200,
    body: {
      score: result.score,
      marks: result.marks,
      prompt: fixPrompt(result),
      ...(body.roast === true ? { roast: roastOf(result) } : {}),
      engine: 'full',
      learn_url: '',
      credit: '',
    },
  };
}
