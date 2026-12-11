/** Who is voting, and whether they may vote in this month (pilot months: curators only). */
import { db } from '@1press/db';
import { getViewer } from '../press/viewer';
import { getVisitor } from '../press/visitor';
import type { MonthRow } from './store';

export interface Voter {
  userId: string | null;
  isCurator: boolean;
  cookieHash: string | null;
  ipHash: string;
  /** Keys the one-vote-per-pair rule checks (member id, else hashed cookie). */
  keys: string[];
}

export async function getVoter(opts: { create?: boolean } = {}): Promise<Voter> {
  const viewer = await getViewer();
  const visitor = await getVisitor(opts);
  let isCurator = false;
  if (viewer.userId) {
    const [p] = await db()<
      { role: string }[]
    >`select role from profiles where id = ${viewer.userId}`;
    isCurator = p?.role === 'curator' || p?.role === 'admin';
  }
  const keys = [viewer.userId, visitor.cookieHash].filter((k): k is string => Boolean(k));
  return {
    userId: viewer.userId,
    isCurator,
    cookieHash: visitor.cookieHash,
    ipHash: visitor.ipHash,
    keys,
  };
}

export function mayVote(month: MonthRow, voter: Voter): boolean {
  return month.status === 'voting' && (!month.is_pilot || voter.isCurator);
}
