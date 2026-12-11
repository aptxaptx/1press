/**
 * POST /api/benchmark/vote { token, pick: 'left' | 'right' }
 * Records one blind vote, then reveals which models made the two screens and hands out the
 * next pair. Labels are only ever sent after the vote is stored.
 */
import { NextResponse } from 'next/server';
import {
  getMonth,
  insertVote,
  pickPair,
  revealLabels,
  VOTE_LIMITS,
  votesToday,
} from '@/lib/benchmark/store';
import { openPair, sealPair } from '@/lib/benchmark/token';
import { getVoter, mayVote } from '@/lib/benchmark/voter';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) =>
  NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(req: Request) {
  let body: { token?: unknown; pick?: unknown };
  try {
    body = await req.json();
  } catch {
    return bad('Send JSON with a token and a pick.');
  }
  if (typeof body.token !== 'string' || (body.pick !== 'left' && body.pick !== 'right'))
    return bad('Send a token and pick left or right.');
  const claims = openPair(body.token);
  if (!claims) return bad('This pair expired. Load a new one.', 410);
  if (Date.now() - claims.t < VOTE_LIMITS.minMsOnPair)
    return bad('Take a moment to look at both screens.', 429);
  const month = await getMonth(claims.m);
  const voter = await getVoter({ create: true });
  if (!month || !mayVote(month, voter)) return bad('Voting is closed for this month.', 403);
  const voterKey = voter.userId ?? voter.cookieHash;
  if (!voterKey) return bad('Cookies are needed to vote once per pair.', 400);
  const today = await votesToday(voterKey, voter.ipHash);
  if (today.voter >= VOTE_LIMITS.perVoterPerDay || today.ip >= VOTE_LIMITS.perIpPerDay)
    return bad('That is enough votes for today. Thank you.', 429);
  const choice = body.pick === 'left' ? claims.l : claims.r;
  const counted = await insertVote({
    voterId: voter.userId,
    visitorHash: voter.cookieHash,
    ipHash: voter.ipHash,
    runA: claims.l,
    runB: claims.r,
    choice,
    isPilot: month.is_pilot,
  });
  const labels = await revealLabels([claims.l, claims.r]);
  const next = await pickPair(month.month, voter.keys);
  const nextToken = next
    ? sealPair(
        Math.random() < 0.5
          ? { l: next.a, r: next.b, m: month.month }
          : { l: next.b, r: next.a, m: month.month },
      )
    : null;
  return NextResponse.json(
    {
      counted,
      reveal: { left: labels[claims.l] ?? 'Unknown', right: labels[claims.r] ?? 'Unknown' },
      next: nextToken ? { token: nextToken, brief: next!.brief } : null,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
