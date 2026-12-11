'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@1press/db';
import { checkDnsProof, emailMatchesDomain } from '@1press/community';
import { claimResolver, claimTarget, type ClaimRow } from '../claims';
import { asViewer } from '../db';
import { currentUser, isCurator } from '../session';

export interface ClaimFormState {
  error?: string;
  ok?: string;
  records?: string[];
}

function str(form: FormData, key: string, max = 200): string {
  return String(form.get(key) ?? '')
    .trim()
    .slice(0, max);
}

export async function startClaim(_prev: ClaimFormState, form: FormData): Promise<ClaimFormState> {
  const type = str(form, 'type', 10);
  const id = str(form, 'id', 64);
  const method = str(form, 'method', 10) === 'email' ? 'email' : 'dns';
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/claim?type=${type}&id=${id}`)}`);
  const target = await asViewer(user, (sql) => claimTarget(sql, type, id));
  if (!target) return { error: 'That work was not found.' };
  if (!target.claimable || !target.domain)
    return { error: target.blocked ?? 'This work cannot be claimed.' };
  if (method === 'email' && !(user.email && emailMatchesDomain(user.email, target.domain)))
    return { error: `Your sign-in email is not on ${target.domain}. Use the DNS record instead.` };
  try {
    await asViewer(
      user,
      (sql) => sql`insert into claims (user_id, item_type, item_id, domain, method)
        values (${user.id}, ${target.type}, ${target.id}, ${target.domain}, ${method})`,
    );
  } catch {
    return { error: 'You already have an open claim for this work.' };
  }
  revalidatePath('/claim');
  return { ok: 'Claim started.' };
}

/**
 * Check the proof and mark the claim verified. Claimants cannot update claims under RLS, so the
 * verified flag is written on the owner connection after the check, scoped to their own claim.
 */
export async function verifyClaim(_prev: ClaimFormState, form: FormData): Promise<ClaimFormState> {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/claim');
  const id = str(form, 'id', 64);
  const rows = await asViewer(
    user,
    (sql) => sql<Pick<ClaimRow, 'id' | 'domain' | 'method' | 'token' | 'status'>[]>`
      select id, domain, method, token, status from claims where id = ${id} and user_id = ${user.id}`,
  );
  const claim = rows[0];
  if (!claim || claim.status !== 'pending')
    return { error: 'This claim is not waiting for proof.' };
  let records: string[] = [];
  if (claim.method === 'email') {
    if (!user.email || !emailMatchesDomain(user.email, claim.domain))
      return { error: `Your sign-in email is not on ${claim.domain}.` };
  } else {
    const proof = await checkDnsProof(claim.domain, claim.token, claimResolver());
    records = proof.records;
    if (!proof.ok)
      return {
        error: `We did not find the record on ${claim.domain} yet. DNS changes can take up to an hour.`,
        records,
      };
  }
  await db()`update claims set status = 'verified', verified_at = now()
    where id = ${claim.id} and user_id = ${user.id} and status = 'pending'`;
  revalidatePath('/claim');
  revalidatePath('/studio/review');
  return { ok: 'Verified. A curator will approve the claim, usually within two days.' };
}

export async function reviewClaim(form: FormData): Promise<void> {
  const user = await currentUser();
  if (!isCurator(user) || !user) redirect('/claim');
  const id = str(form, 'id', 64);
  const decision = str(form, 'decision', 10);
  const reason = str(form, 'reason', 500) || 'Proof did not match the work.';
  await asViewer(user, (sql) =>
    decision === 'approve'
      ? sql`select approve_claim(${id})`
      : sql`select reject_claim(${id}, ${reason})`,
  );
  revalidatePath('/studio/review');
}
