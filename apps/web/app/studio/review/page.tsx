import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { reviewClaim } from '@/lib/community/actions/claims';
import { claimQueue } from '@/lib/community/claims';
import { asViewer } from '@/lib/community/db';
import { profileHref } from '@/lib/community/links';
import { currentUser, isCurator } from '@/lib/community/session';
import { reviewQueue, systemReviewQueue } from '@/lib/community/studio';
import s from '../patterns.module.css';
import { StudioTabs } from '../StudioTabs';
import { ReviewForm } from './ReviewForm';

export const metadata: Metadata = { title: 'Review queue', robots: { index: false } };

export default async function ReviewQueuePage() {
  const user = await currentUser();
  if (!isCurator(user) || !user) redirect('/studio');
  const [patterns, systems, claims] = await asViewer(user, (sql) =>
    Promise.all([reviewQueue(sql), systemReviewQueue(sql), claimQueue(sql)]),
  );

  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Review queue</h1>
        <p className={k.lede}>
          Approve only what meets the taste standard: clear hierarchy, restraint, real content and 3
          to 5 why points that teach something.
        </p>
      </header>
      <StudioTabs current="/studio/review" curator />

      <section aria-labelledby="patterns-h">
        <h2 id="patterns-h" className={k.h2}>
          Patterns <span className={k.muted}>({patterns.length})</span>
        </h2>
        {patterns.length === 0 ? (
          <Empty title="No patterns waiting" />
        ) : (
          <ul className={s.list}>
            {patterns.map((p) => {
              const colors = Object.entries((p.tokens.colors ?? {}) as Record<string, string>);
              return (
                <li key={p.id} className={s.review} aria-labelledby={`p-${p.id}`}>
                  <div className={k.stack}>
                    <img
                      className={s.shot}
                      src={p.imageUrl}
                      alt={`Screenshot for ${p.title}`}
                      width={p.width}
                      height={p.height}
                    />
                    {colors.length ? (
                      <ul className={s.swatches} aria-label="Tokens">
                        {colors.map(([role, hex]) => (
                          <li key={role} className={s.swatch}>
                            <span
                              className={s.chip}
                              style={{ background: hex }}
                              aria-hidden="true"
                            />
                            {role} {hex}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <div className={k.stack}>
                    <div className={k.stack} style={{ gap: 'var(--space-1)' }}>
                      <h3
                        id={`p-${p.id}`}
                        className={k.h2}
                        style={{ marginBottom: 0, fontSize: 'var(--text-3)' }}
                      >
                        {p.title}
                      </h3>
                      <span className={`${k.small} ${k.muted}`}>
                        {p.creatorHandle ? (
                          <Link href={profileHref(p.creatorHandle)}>@{p.creatorHandle}</Link>
                        ) : (
                          'Unknown creator'
                        )}
                        {p.screenType ? ` · ${p.screenType.replace(/-/g, ' ')}` : ''}
                        {p.uiElements.length ? ` · ${p.uiElements.join(', ')}` : ''}
                      </span>
                      {p.summary ? <p>{p.summary}</p> : null}
                    </div>
                    <ol className={s.points}>
                      {p.why.map((w, i) => (
                        <li key={i}>
                          <strong>{w.title}.</strong> {w.body}
                          {w.principle ? <span className={k.muted}> ({w.principle})</span> : null}
                        </li>
                      ))}
                    </ol>
                    <details>
                      <summary className={k.buttonGhost} style={{ display: 'inline-flex' }}>
                        Prompt
                      </summary>
                      <pre className={s.prompt}>{p.prompt}</pre>
                    </details>
                    <ReviewForm id={p.id} title={p.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={k.section} aria-labelledby="systems-h">
        <h2 id="systems-h" className={k.h2}>
          Design systems <span className={k.muted}>({systems.length})</span>
        </h2>
        {systems.length === 0 ? (
          <Empty title="No design systems waiting" />
        ) : (
          <ul className={s.list}>
            {systems.map((sys) => (
              <li key={sys.id} className={k.card} aria-labelledby={`s-${sys.id}`}>
                <div className={k.stack}>
                  <h3
                    id={`s-${sys.id}`}
                    className={k.h2}
                    style={{ marginBottom: 0, fontSize: 'var(--text-3)' }}
                  >
                    {sys.name}
                  </h3>
                  <span className={`${k.small} ${k.muted}`}>
                    {sys.ownerHandle ? (
                      <Link href={profileHref(sys.ownerHandle)}>@{sys.ownerHandle}</Link>
                    ) : (
                      'Unknown owner'
                    )}
                    {sys.version ? ` · version ${sys.version}` : ' · no version yet'}
                    {sys.forkedFrom ? ` · forked from ${sys.forkedFrom}` : ''}
                  </span>
                  {sys.description ? <p>{sys.description}</p> : null}
                  <ul className={s.swatches} aria-label="Light colors">
                    {Object.entries(sys.colors).map(([role, hex]) => (
                      <li key={role} className={s.swatch}>
                        <span className={s.chip} style={{ background: hex }} aria-hidden="true" />
                        {role} {hex}
                      </li>
                    ))}
                  </ul>
                  {sys.rules.length ? (
                    <ul className={s.points}>
                      {sys.rules.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  ) : null}
                  <Link href={`/s/${sys.slug}`}>
                    Open the live preview<span className={k.visuallyHidden}> of {sys.name}</span>
                  </Link>
                  <ReviewForm id={sys.id} title={sys.name} kind="system" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={k.section} aria-labelledby="claims-h">
        <h2 id="claims-h" className={k.h2}>
          Claims <span className={k.muted}>({claims.length})</span>
        </h2>
        {claims.length === 0 ? (
          <Empty title="No open claims" />
        ) : (
          <ul className={s.list}>
            {claims.map((c) => (
              <li key={c.id} className={k.card}>
                <div className={k.row} style={{ justifyContent: 'space-between' }}>
                  <strong>
                    {c.itemName ?? c.itemType} <span className={k.muted}>({c.itemType})</span>
                  </strong>
                  <span className={c.status === 'verified' ? k.pill : k.pillMuted}>
                    {c.status === 'verified' ? 'Proof verified' : 'Waiting for proof'}
                  </span>
                </div>
                <p className={k.small}>
                  {c.handle ? <Link href={profileHref(c.handle)}>@{c.handle}</Link> : c.name} claims{' '}
                  <strong>{c.domain}</strong> by{' '}
                  {c.method === 'dns' ? 'DNS TXT record' : 'sign-in email on the domain'}
                  {c.verifiedAt ? `, verified ${c.verifiedAt.toISOString().slice(0, 10)}` : ''}.
                </p>
                <form action={reviewClaim} className={k.row}>
                  <input type="hidden" name="id" value={c.id} />
                  <label className={k.visuallyHidden} htmlFor={`claim-reason-${c.id}`}>
                    Reason, if rejecting
                  </label>
                  <input
                    className={k.input}
                    style={{ flex: 1, minWidth: 200 }}
                    id={`claim-reason-${c.id}`}
                    name="reason"
                    placeholder="Reason, if rejecting"
                  />
                  {c.status === 'verified' ? (
                    <button className={k.button} type="submit" name="decision" value="approve">
                      Approve claim
                    </button>
                  ) : null}
                  <button
                    className={k.buttonSecondary}
                    type="submit"
                    name="decision"
                    value="reject"
                  >
                    Reject
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
