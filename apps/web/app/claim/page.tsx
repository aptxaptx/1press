import type { Metadata } from 'next';
import Link from 'next/link';
import { emailMatchesDomain, expectedTxtRecord } from '@1press/community';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { claimTarget, myClaims, type ClaimRow } from '@/lib/community/claims';
import { asViewer } from '@/lib/community/db';
import { requireUser } from '@/lib/community/session';
import s from './claim.module.css';
import { StartClaim, VerifyClaim } from './ClaimForms';

export const metadata: Metadata = { title: 'Claim your work', robots: { index: false } };

type Props = { searchParams: Promise<{ type?: string; id?: string }> };

const STATUS: Record<ClaimRow['status'], string> = {
  pending: 'Waiting for proof',
  verified: 'Verified, waiting for a curator',
  approved: 'Approved',
  rejected: 'Not approved',
};

function Proof({ claim }: { claim: ClaimRow }) {
  if (claim.status === 'pending' && claim.method === 'dns') {
    return (
      <div className={k.stack}>
        <ol className={s.steps}>
          <li>
            In your DNS provider, add a TXT record on <strong>{claim.domain}</strong> (or on{' '}
            <strong>_1press.{claim.domain}</strong>) with this value:
            <div className={s.record} style={{ marginTop: 'var(--space-2)' }}>
              {expectedTxtRecord(claim.token)}
            </div>
          </li>
          <li>Wait a few minutes for it to spread, then check it here.</li>
        </ol>
        <VerifyClaim id={claim.id} label="Check DNS record" />
      </div>
    );
  }
  if (claim.status === 'pending') return <VerifyClaim id={claim.id} label="Verify with my email" />;
  if (claim.status === 'verified')
    return (
      <p className={k.muted}>Proof checked. A curator approves claims, usually within two days.</p>
    );
  if (claim.status === 'approved')
    return <p className={k.muted}>Pulls of this work now credit you and show in your analytics.</p>;
  return <p className={k.muted}>{claim.reason ?? 'A curator did not approve this claim.'}</p>;
}

export default async function ClaimPage({ searchParams }: Props) {
  const { type = '', id = '' } = await searchParams;
  const next =
    type && id ? `/claim?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}` : '/claim';
  const user = await requireUser(next);
  const [target, claims] = await asViewer(user, (sql) =>
    Promise.all([
      type && id ? claimTarget(sql, type, id) : Promise.resolve(null),
      myClaims(sql, user.id),
    ]),
  );
  // The viewer's latest claim on this work; a rejected one gives way to a fresh start.
  const mine = target ? claims.find((c) => c.itemId === target.id) : undefined;
  const open = mine && (mine.status !== 'rejected' || !target?.claimable) ? mine : undefined;

  return (
    <div className={`${k.page} ${k.narrow}`}>
      <header className={k.header}>
        <h1 className={k.title}>Claim your work</h1>
        <p className={k.lede}>
          Made an app or screen the Explorer captured? Prove you own its domain and pulls credit you
          from then on.
        </p>
      </header>

      {type && id && !target ? (
        <p className={k.error} role="alert" style={{ marginBottom: 'var(--space-8)' }}>
          That work was not found. Claims cover published apps and patterns.
        </p>
      ) : null}

      {target ? (
        <section className={s.target} aria-labelledby="target">
          <span className={`${k.small} ${k.muted}`}>
            {target.type === 'app' ? 'App' : 'Pattern'}
          </span>
          <h2 id="target" className={k.h2} style={{ marginBottom: 0 }}>
            {target.name}
          </h2>
          <a href={target.url} target="_blank" rel="noopener noreferrer" className={k.small}>
            {target.url}
          </a>
          <div style={{ marginTop: 'var(--space-4)' }}>
            {open ? (
              <div className={k.stack}>
                <p>
                  <span className={k.pill}>{STATUS[open.status]}</span>
                </p>
                <Proof claim={open} />
              </div>
            ) : target.claimable && target.domain ? (
              <StartClaim
                type={target.type}
                id={target.id}
                domain={target.domain}
                emailMatches={Boolean(user.email && emailMatchesDomain(user.email, target.domain))}
              />
            ) : (
              <p className={k.muted}>{target.blocked}</p>
            )}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="mine">
        <h2 id="mine" className={k.h2}>
          Your claims
        </h2>
        {claims.length === 0 ? (
          <Empty title="No claims yet">
            <p>Open an app page and choose Claim, or follow a claim link.</p>
          </Empty>
        ) : (
          <table className={k.table}>
            <thead>
              <tr>
                <th scope="col">Work</th>
                <th scope="col">Domain</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {claims.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/claim?type=${c.itemType}&id=${c.itemId}`}>
                      {c.itemName ?? c.itemType}
                    </Link>
                  </td>
                  <td>{c.domain}</td>
                  <td>{STATUS[c.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
