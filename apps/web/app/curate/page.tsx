import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { as, userClaims } from '@1press/db';
import { isCurator, requireUser } from '@/lib/auth';
import { fixTags, reviewDraft } from '@/lib/curation/actions';
import { curateQueue } from '@/lib/curation/queue';
import { FeatureToggle, MakePattern, SubmissionReview } from './CurateForms';
import s from './curate.module.css';

export const metadata: Metadata = { title: 'Curator queue', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function CuratePage() {
  const user = await requireUser('/curate');
  if (!isCurator(user)) notFound();
  const q = await as(userClaims(user.id), (sql) => curateQueue(sql));
  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>Curator queue</h1>
        <p className={s.lede}>
          The <Link href="/standard">taste standard</Link> is the only test. Creator drafts, systems
          and claims are in the <Link href="/studio/review">studio review queue</Link>; comments and
          reports in <Link href="/community/moderation">moderation</Link>; weekly issues in{' '}
          <Link href="/community/weekly">weekly</Link>; creator applications in{' '}
          <Link href="/creators/review">creator review</Link>. Tagging accuracy is measured against
          the <Link href="/admin/gold">gold labels</Link>.
        </p>
        <nav aria-label="Queue sections" className={s.jump}>
          <a href="#submissions">Submissions ({q.counts.submissions})</a>
          <a href="#drafts">Explorer drafts ({q.counts.drafts})</a>
          <a href="#tags">Low-confidence tags ({q.counts.low})</a>
          <a href="#candidates">Featured candidates ({q.counts.candidates})</a>
          <a href="#featuring">Featuring</a>
        </nav>
      </header>

      <section id="submissions" aria-labelledby="submissions-h" className={s.section}>
        <h2 id="submissions-h" className={s.h2}>
          Submissions
        </h2>
        {q.submissions.length ? (
          <ul className={s.list}>
            {q.submissions.map((sub) => (
              <li key={sub.id} className={s.card} data-testid="submission">
                <div className={s.subHead}>
                  <a
                    href={sub.url}
                    rel="noopener noreferrer nofollow"
                    target="_blank"
                    className={s.url}
                  >
                    {sub.url}
                  </a>
                  <span className={s.muted}>
                    from {sub.handle ? `@${sub.handle}` : (sub.name ?? 'a member')}
                  </span>
                </div>
                {sub.note ? <p>{sub.note}</p> : null}
                {sub.screenshots.length ? (
                  <div className={s.shots}>
                    {sub.screenshots.map((src) => (
                      <img key={src} src={src} alt="Submitted screenshot" loading="lazy" />
                    ))}
                  </div>
                ) : (
                  <p className={s.muted}>No screenshots: approving queues the site for capture.</p>
                )}
                <SubmissionReview
                  id={sub.id}
                  screenTypes={q.screenTypes}
                  categories={q.categories}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.muted}>No submissions waiting.</p>
        )}
      </section>

      <section id="drafts" aria-labelledby="drafts-h" className={s.section}>
        <h2 id="drafts-h" className={s.h2}>
          Explorer drafts
        </h2>
        {q.drafts.length ? (
          <ul className={s.grid}>
            {q.drafts.map((d) => (
              <li key={d.id} className={s.card}>
                <img src={d.thumb_url ?? d.image_url} alt="" className={s.thumb} loading="lazy" />
                <span>
                  {d.app_name} · {d.screen_type ?? 'untyped'}
                </span>
                <form action={reviewDraft} className={s.actions}>
                  <input type="hidden" name="id" value={d.id} />
                  <button className={s.primary} name="decision" value="publish" type="submit">
                    Publish
                  </button>
                  <button className={s.secondary} name="decision" value="reject" type="submit">
                    Reject
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.muted}>
            No drafts. Explorer screens publish with the auto-captured label.
          </p>
        )}
      </section>

      <section id="tags" aria-labelledby="tags-h" className={s.section}>
        <h2 id="tags-h" className={s.h2}>
          Low-confidence tags
        </h2>
        {q.lowConfidence.length ? (
          <ul className={s.grid}>
            {q.lowConfidence.map((sc) => (
              <li key={sc.id} className={s.card}>
                <Link href={`/screens/${sc.id}`}>
                  <img
                    src={sc.thumb_url ?? sc.image_url}
                    alt=""
                    className={s.thumb}
                    loading="lazy"
                  />
                </Link>
                <span className={s.muted}>
                  {sc.app_name} · confidence {Math.round(sc.tag_confidence * 100)}%
                </span>
                <form action={fixTags} className={s.tagForm}>
                  <input type="hidden" name="id" value={sc.id} />
                  <label className={s.small}>
                    Screen type
                    <select
                      name="screen_type"
                      defaultValue={sc.screen_type ?? ''}
                      className={s.select}
                    >
                      <option value="">None</option>
                      {q.screenTypes.map((t) => (
                        <option key={t.slug} value={t.slug}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={s.small}>
                    UI elements, comma separated
                    <input
                      name="ui_elements"
                      defaultValue={sc.ui_elements.join(', ')}
                      className={s.select}
                    />
                  </label>
                  <button className={s.primary} type="submit">
                    Save tags
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.muted}>Every published screen is tagged with confidence.</p>
        )}
      </section>

      <section id="candidates" aria-labelledby="candidates-h" className={s.section}>
        <h2 id="candidates-h" className={s.h2}>
          Featured candidates
        </h2>
        <p className={s.muted}>
          Explorer screens the rubric model scored highest. Turn the best into patterns; the rest
          stay in the library. Reference screens never appear here.
        </p>
        {q.candidates.length ? (
          <ul className={s.grid}>
            {q.candidates.map((c) => (
              <li key={c.id} className={s.card} data-testid="candidate">
                <Link href={`/screens/${c.id}`}>
                  <img
                    src={c.thumb_url ?? c.image_url}
                    alt={`${c.app_name} ${c.screen_type ?? 'screen'}`}
                    className={s.thumb}
                    loading="lazy"
                  />
                </Link>
                <span>
                  {c.app_name} · {c.screen_type ?? 'untyped'} · rubric{' '}
                  {c.rubric_avg?.toFixed(1) ?? 'none'}
                </span>
                {c.rubric_note ? <p className={s.muted}>{c.rubric_note}</p> : null}
                {c.marks.length ? (
                  <ul className={s.marks} aria-label="Taste marks">
                    {c.marks.slice(0, 4).map((m, i) => (
                      <li key={i}>
                        {m.severity}: {m.title}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={s.muted}>No taste marks.</p>
                )}
                <MakePattern id={c.id} appName={c.app_name} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.muted}>No candidates waiting.</p>
        )}
      </section>

      <section id="featuring" aria-labelledby="featuring-h" className={s.section}>
        <h2 id="featuring-h" className={s.h2}>
          Featuring
        </h2>
        <p className={s.muted}>
          Featured patterns need a rubric average of 4 or more and 3 annotated callouts. Every
          decision is listed in the public <Link href="/featuring-log">featuring log</Link>.
        </p>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">Pattern</th>
              <th scope="col">Rubric</th>
              <th scope="col">Callouts</th>
              <th scope="col">
                <span className="visually-hidden">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {q.patterns.map((p) => {
              const eligible = (p.rubric_avg ?? 0) >= 4 && p.callouts >= 3;
              return (
                <tr key={p.id}>
                  <td>
                    <Link href={`/p/${p.slug}`}>{p.title}</Link>
                  </td>
                  <td>{p.rubric_avg?.toFixed(1) ?? 'none'}</td>
                  <td>{p.callouts}</td>
                  <td>
                    <FeatureToggle
                      id={p.id}
                      title={p.title}
                      featured={p.featured}
                      eligible={eligible}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
