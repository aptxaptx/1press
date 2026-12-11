'use server';

import { createHash } from 'node:crypto';
import type { TasteResult } from '@1press/taste';
import { roast } from '@1press/tools/check/roast';
import { checkCode } from '@1press/tools/check/score';
import { currentUserId } from '../tools/_lib/session';
import { fetchPageForCheck } from './_lib/fetch';
import { allow } from './_lib/limit';
import { seedOf } from './_lib/shape';
import { insertCheck } from './_lib/store';

/** Longest pasted or uploaded source accepted (the checker reads the first 200k characters). */
const MAX_CODE = 500_000;

export type UrlCheckResult =
  | { ok: true; url: string; result: TasteResult; kind: string; truncated: boolean }
  | { ok: false; reason: string };

/** Fetch a public page (sandboxed, see _lib/fetch.ts) and score its HTML and CSS as code. */
export async function checkUrl(raw: string): Promise<UrlCheckResult> {
  if (!(await allow('check-url', 20, 10 * 60_000))) {
    return { ok: false, reason: 'Too many URL checks. Try again in a few minutes.' };
  }
  const page = await fetchPageForCheck(String(raw ?? ''));
  if (!page.ok) return page;
  const { result, facts } = checkCode(
    page.source,
    /\.css($|\?)/i.test(page.url) ? 'page.css' : 'page.html',
  );
  return { ok: true, url: page.url, result, kind: facts.kind, truncated: facts.truncated };
}

export type ShareInput =
  { mode: 'code'; code: string; filename?: string } | { mode: 'url'; url: string };
export type ShareResult = { ok: true; id: string; href: string } | { ok: false; reason: string };

/**
 * Share a result. The input is scored again on the server so shared scores cannot be forged,
 * then only the score, marks, roast and a SHA-256 of the input are stored. The code is not.
 */
export async function shareCheck(input: ShareInput): Promise<ShareResult> {
  if (!(await allow('check-share', 30, 10 * 60_000))) {
    return { ok: false, reason: 'Too many shares. Try again in a few minutes.' };
  }
  let source: string;
  let seedText: string;
  let result: TasteResult;
  if (input?.mode === 'code') {
    const code = typeof input.code === 'string' ? input.code : '';
    if (!code.trim()) return { ok: false, reason: 'Paste some code first.' };
    if (code.length > MAX_CODE) return { ok: false, reason: 'That code is too long to share.' };
    const filename = typeof input.filename === 'string' ? input.filename.slice(0, 120) : undefined;
    result = checkCode(code, filename).result;
    source = code;
    seedText = code;
  } else if (input?.mode === 'url') {
    const page = await fetchPageForCheck(String(input.url ?? ''));
    if (!page.ok) return page;
    result = checkCode(
      page.source,
      /\.css($|\?)/i.test(page.url) ? 'page.css' : 'page.html',
    ).result;
    source = page.url;
    seedText = page.url;
  } else {
    return { ok: false, reason: 'Nothing to share.' };
  }
  const inputHash = createHash('sha256').update(source).digest('hex');
  try {
    const id = await insertCheck({
      userId: await currentUserId(),
      inputHash,
      result,
      roast: roast(result, seedOf(seedText)),
    });
    return id
      ? { ok: true, id, href: `/check/${id}` }
      : { ok: false, reason: 'Could not share right now. Try again.' };
  } catch {
    return { ok: false, reason: 'Could not share right now. Try again.' };
  }
}
