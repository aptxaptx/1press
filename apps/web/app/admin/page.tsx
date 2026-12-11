import type { Metadata } from 'next';
import Link from 'next/link';
import { DEFAULT_DAILY_AI_BUDGET_CENTS } from '@1press/taste/press/limits';
import { requireStaff } from '@/lib/admin/access';
import {
  costs,
  coverage,
  JOB_STATUSES,
  metrics,
  openTakedowns,
  queue,
  redesignDrafts,
  tagging,
  users,
} from '@/lib/admin/data';
import {
  fmtAge,
  fmtCents,
  fmtDate,
  fmtDateTime,
  fmtInt,
  fmtPct,
  fmtRatio,
  hoursSince,
} from '@/lib/admin/format';
import { GOLD_TARGET } from '@/lib/admin/gold';
import { asViewer } from '@/lib/community/db';
import { CountTable, Empty, Section, Stat, Stats } from './_components/Kit';
import { EvalTable } from './_components/EvalTable';
import { ReplayForm } from './_components/ReplayForm';
import { RoleForm } from './_components/RoleForm';
import s from './admin.module.css';

export const metadata: Metadata = {
  title: 'Admin · 1press',
  robots: { index: false, follow: false },
};

const SECTIONS = [
  ['metrics', 'Metrics'],
  ['queue', 'Queue'],
  ['coverage', 'Coverage'],
  ['tagging', 'Tagging'],
  ['cost', 'Cost'],
  ['takedowns', 'Takedowns'],
  ['users', 'Users'],
  ['redesigns', 'Redesign watch'],
] as const;

const SLA_HOURS = 48;

function pressBudget(): { cents: number; fromEnv: boolean } {
  const raw = process.env.PRESS_AI_BUDGET_CENTS;
  const v = Number(raw);
  if (raw !== undefined && raw !== '' && Number.isFinite(v) && v >= 0) {
    return { cents: v, fromEnv: true };
  }
  return { cents: DEFAULT_DAILY_AI_BUDGET_CENTS, fromEnv: false };
}

export default async function AdminPage() {
  const user = await requireStaff('/admin', ['admin']);
  const data = await asViewer(user, async (sql) => ({
    metrics: await metrics(sql),
    queue: await queue(sql),
    coverage: await coverage(sql),
    tagging: await tagging(sql),
    costs: await costs(sql),
    takedowns: await openTakedowns(sql),
    users: await users(sql),
    redesigns: await redesignDrafts(sql),
  }));
  const { metrics: m, queue: q, coverage: c, tagging: t, costs: k, takedowns, redesigns } = data;
  const budget = pressBudget();
  const now = Date.now();
  const overdue = takedowns.filter((d) => d.hours >= SLA_HOURS).length;
  const latestEval = t.evals[0] ?? null;
  const candidates = c.candidatesByStatus.reduce((a, r) => a + r.n, 0);
  const benchVotes = m.benchmark.votes || m.benchmark.pilotVotes;
  const benchWins = m.benchmark.votes ? m.benchmark.wins : m.benchmark.pilotWins;

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div>
          <h1 className={s.title}>Admin</h1>
          <p className={s.lede}>
            The library, the Explorer and the community at a glance. Every number comes from the
            database; where there is nothing to count yet, it says so.
          </p>
        </div>
        <Link className={s.secondary} href="/admin/gold">
          Label gold screens
        </Link>
      </header>

      <nav aria-label="Dashboard sections" className={s.toc}>
        <ul>
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`}>{label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <Section
        id="metrics"
        title="Metrics"
        lede="The section 2 scorecard. Pulls come from the pulls table; session metrics need product analytics."
      >
        <Stats>
          <Stat
            label="Weekly pulls"
            value={m.pullsThisWeek ? fmtInt(m.pullsThisWeek) : null}
            note={m.pullsThisWeek ? `${fmtInt(m.pullsLastWeek)} the week before` : undefined}
          />
          <Stat
            label="Creator pulls per creator"
            value={m.creatorsPulled ? fmtInt(m.creatorPullsTotal / m.creatorsPulled) : null}
            note={
              m.creatorsPulled
                ? `${fmtInt(m.creatorsPulled)} ${m.creatorsPulled === 1 ? 'creator' : 'creators'} this week`
                : undefined
            }
          />
          <Stat
            label="Benchmark lift"
            value={benchVotes ? fmtPct(benchWins, benchVotes) : null}
            note={
              benchVotes
                ? `with-1press win rate, ${fmtInt(benchVotes)} ${m.benchmark.votes ? 'blind' : 'pilot'} votes`
                : undefined
            }
          />
          <Stat label="Activation" value={null} note="Needs PostHog" />
          <Stat label="Aha rate" value={null} note="Needs PostHog" />
          <Stat
            label="Week-4 retention"
            value={m.retention.cohort ? fmtPct(m.retention.retained, m.retention.cohort) : null}
            note={
              m.retention.cohort
                ? `of ${fmtInt(m.retention.cohort)} pullers from 4+ weeks ago`
                : undefined
            }
          />
        </Stats>
        <div className={s.grid2}>
          <CountTable
            title="Pulls by source, last 7 days"
            keyLabel="Source"
            rows={m.pullsBySource}
          />
          <div className={s.panel}>
            <h3 className={s.h3}>Top creators, last 7 days</h3>
            {m.creatorPulls.length === 0 ? (
              <Empty />
            ) : (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col">Creator</th>
                    <th scope="col" className={s.num}>
                      Pulls
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {m.creatorPulls.map((r) => (
                    <tr key={`${r.handle}-${r.name}`}>
                      <th scope="row" className={s.rowHead}>
                        {r.handle ? <Link href={`/@${r.handle}`}>{r.name}</Link> : r.name}
                      </th>
                      <td className={s.num}>{fmtInt(r.n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </Section>

      <Section
        id="queue"
        title="Queue"
        lede="Explorer jobs by kind and status. Dead jobs used every attempt; replay puts them back with fresh attempts."
      >
        <Stats>
          {JOB_STATUSES.map((st) => (
            <Stat
              key={st}
              label={st[0]!.toUpperCase() + st.slice(1)}
              value={fmtInt(q.totals[st])}
              tone={(st === 'dead' || st === 'failed') && q.totals[st] > 0 ? 'danger' : undefined}
            />
          ))}
          <Stat
            label="Oldest ready job waiting"
            value={q.oldestQueuedMinutes === null ? null : fmtAge(q.oldestQueuedMinutes / 60)}
            note={q.oldestQueuedMinutes === null ? 'Nothing waiting' : undefined}
          />
        </Stats>
        <div className={s.panel}>
          <h3 className={s.h3}>Jobs by kind</h3>
          {q.byKind.length === 0 ? (
            <Empty>No jobs yet. The queue fills when the Explorer runs.</Empty>
          ) : (
            <div className={s.tableWrap}>
              <table className={s.table} data-testid="queue-table">
                <thead>
                  <tr>
                    <th scope="col">Kind</th>
                    {JOB_STATUSES.map((st) => (
                      <th key={st} scope="col" className={s.num}>
                        {st[0]!.toUpperCase() + st.slice(1)}
                      </th>
                    ))}
                    <th scope="col">
                      <span className={s.visuallyHidden}>Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {q.byKind.map((r) => (
                    <tr key={r.kind}>
                      <th scope="row" className={s.rowHead}>
                        {r.kind}
                      </th>
                      {JOB_STATUSES.map((st) => (
                        <td
                          key={st}
                          className={`${s.num} ${(st === 'dead' || st === 'failed') && r.counts[st] ? s.danger : ''}`}
                        >
                          {fmtInt(r.counts[st])}
                        </td>
                      ))}
                      <td className={s.actionsCell}>
                        {r.counts.dead > 0 ? (
                          <ReplayForm kind={r.kind} dead={r.counts.dead} />
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <CountTable
          title="Pages skipped by policy, latest run per app"
          keyLabel="Reason"
          rows={q.skipReasons}
        />
        <div className={s.panel}>
          <h3 className={s.h3}>Recent failures</h3>
          {q.failed.length === 0 ? (
            <Empty>No failed or dead jobs.</Empty>
          ) : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col">Kind</th>
                    <th scope="col">App</th>
                    <th scope="col">Status</th>
                    <th scope="col" className={s.num}>
                      Attempts
                    </th>
                    <th scope="col">Error</th>
                    <th scope="col">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {q.failed.map((j) => (
                    <tr key={j.id}>
                      <th scope="row" className={s.rowHead}>
                        {j.kind}
                      </th>
                      <td>{j.app ?? <span className={s.muted}>None</span>}</td>
                      <td>
                        <span className={`${s.chip} ${j.status === 'dead' ? s.chipDanger : ''}`}>
                          {j.status}
                        </span>
                      </td>
                      <td className={s.num}>
                        {j.attempts} of {j.max_attempts}
                      </td>
                      <td className={s.errorCell}>
                        <code>{j.error ?? 'No message'}</code>
                      </td>
                      <td className={s.nowrap}>{fmtDateTime(j.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Section>

      <Section
        id="coverage"
        title="Coverage"
        lede="Published apps and current screens only; superseded screens live in app history."
      >
        <Stats>
          <Stat label="Apps" value={fmtInt(c.apps)} />
          <Stat label="Current screens" value={fmtInt(c.screens)} />
          <Stat label="Flows" value={fmtInt(c.flows)} />
          <Stat
            label="Explorer candidates"
            value={candidates ? fmtInt(candidates) : null}
            note={candidates ? undefined : 'Discover has not run yet'}
          />
        </Stats>
        <div className={s.grid3}>
          <CountTable title="Apps by category" keyLabel="Category" rows={c.appsByCategory} />
          <CountTable title="Apps by platform" keyLabel="Platform" rows={c.appsByPlatform} />
          <CountTable title="Screens by platform" keyLabel="Platform" rows={c.screensByPlatform} />
          <CountTable
            title="Screens by type, top 15"
            keyLabel="Screen type"
            rows={c.screensByType}
          />
          <CountTable
            title="Screens by score route"
            keyLabel="Route"
            rows={c.screensByRoute}
            labels={{
              library: 'Library',
              candidate: 'Curator candidate',
              reference: 'Reference only',
            }}
          />
          <CountTable title="Candidates by status" keyLabel="Status" rows={c.candidatesByStatus} />
        </div>
      </Section>

      <Section
        id="tagging"
        title="Tagging accuracy"
        lede="Machine tags measured against the human gold set (section 19)."
      >
        <Stats>
          <Stat
            label="Low-confidence screens"
            value={fmtInt(t.lowConfidence)}
            note="tag confidence under 0.6"
            tone={t.lowConfidence ? 'warning' : undefined}
          />
          <Stat
            label="Gold labels"
            value={fmtInt(t.gold)}
            note={
              <>
                of {fmtInt(GOLD_TARGET)} · <Link href="/admin/gold">Label more</Link>
              </>
            }
          />
          <Stat
            label="Screen type accuracy"
            value={latestEval ? fmtRatio(latestEval.screen_type_accuracy) : null}
            note={
              latestEval
                ? `${latestEval.tagger}, ${fmtDate(latestEval.created_at)}`
                : 'No eval run yet'
            }
          />
          <Stat
            label="Element F1"
            value={latestEval ? fmtRatio(latestEval.elements_f1) : null}
            note={latestEval ? undefined : 'No eval run yet'}
          />
        </Stats>
        <div className={s.panel}>
          <h3 className={s.h3}>Latest evals</h3>
          {t.evals.length === 0 ? (
            <Empty>
              No eval runs yet. Label screens, then run{' '}
              <code>pnpm --filter @1press/workers gold:eval</code>.
            </Empty>
          ) : (
            <EvalTable evals={t.evals} />
          )}
        </div>
      </Section>

      <Section
        id="cost"
        title="Cost and AI spend"
        lede="Recorded spend per job, press and AI call (section 33)."
      >
        <Stats>
          <Stat
            label="Explorer, 7 days"
            value={fmtCents(k.explorer.d7)}
            note={`${fmtCents(k.explorer.d30)} in 30 days`}
          />
          <Stat
            label="Presses, 7 days"
            value={fmtCents(k.presses.d7)}
            note={`${fmtCents(k.presses.d30)} in 30 days`}
          />
          <Stat label="AI calls today" value={fmtCents(k.aiToday)} note="UTC day" />
          <Stat
            label="Daily press budget"
            value={fmtCents(budget.cents)}
            note={
              budget.fromEnv ? 'PRESS_AI_BUDGET_CENTS' : 'Default; PRESS_AI_BUDGET_CENTS not set'
            }
          />
        </Stats>
        <div className={s.grid2}>
          <div className={s.panel}>
            <h3 className={s.h3}>AI spend by feature</h3>
            {k.aiByFeature.length === 0 ? (
              <Empty />
            ) : (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col" className={s.num}>
                      7 days
                    </th>
                    <th scope="col" className={s.num}>
                      30 days
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {k.aiByFeature.map((r) => (
                    <tr key={r.feature}>
                      <th scope="row" className={s.rowHead}>
                        {r.feature}
                      </th>
                      <td className={s.num}>{fmtCents(r.d7)}</td>
                      <td className={s.num}>{fmtCents(r.d30)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className={s.panel}>
            <h3 className={s.h3}>Budget alerts</h3>
            {k.alerts.length === 0 ? (
              <Empty>No budget alerts. Alerts fire at 80% of a daily budget.</Empty>
            ) : (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Feature</th>
                    <th scope="col" className={s.num}>
                      Spent
                    </th>
                    <th scope="col" className={s.num}>
                      Budget
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {k.alerts.map((a) => (
                    <tr key={`${a.day}-${a.feature}`}>
                      <th scope="row" className={s.rowHead}>
                        {a.day}
                      </th>
                      <td>{a.feature}</td>
                      <td className={s.num}>{fmtCents(a.spent_cents)}</td>
                      <td className={s.num}>{fmtCents(a.budget_cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </Section>

      <Section
        id="takedowns"
        title="Takedowns"
        lede={`Open requests, oldest first. The promise is a response within ${SLA_HOURS} hours.`}
      >
        <Stats>
          <Stat label="Open" value={fmtInt(takedowns.length)} />
          <Stat
            label={`Over ${SLA_HOURS} hours`}
            value={fmtInt(overdue)}
            tone={overdue ? 'danger' : undefined}
          />
        </Stats>
        <div className={s.panel}>
          {takedowns.length === 0 ? (
            <Empty>No open takedown requests.</Empty>
          ) : (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <caption className={s.visuallyHidden}>Open takedown requests</caption>
                <thead>
                  <tr>
                    <th scope="col">Age</th>
                    <th scope="col">URL</th>
                    <th scope="col">Contact</th>
                    <th scope="col">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {takedowns.map((d) => (
                    <tr key={d.id}>
                      <th scope="row" className={`${s.rowHead} ${s.nowrap}`}>
                        {fmtAge(hoursSince(d.created_at, now))}
                        {d.hours >= SLA_HOURS ? (
                          <span className={`${s.chip} ${s.chipDanger}`}>Over SLA</span>
                        ) : null}
                      </th>
                      <td className={s.break}>{d.url}</td>
                      <td className={s.break}>{d.contact}</td>
                      <td>{d.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Section>

      <Section id="users" title="Users and roles">
        <Stats>
          {data.users.byRole.map((r) => (
            <Stat
              key={r.key}
              label={`${r.key[0]!.toUpperCase()}${r.key.slice(1)}s`}
              value={fmtInt(r.n)}
            />
          ))}
        </Stats>
        <div className={s.grid2}>
          <div className={s.panel}>
            <h3 className={s.h3}>Admins and curators</h3>
            {data.users.staff.length === 0 ? (
              <Empty />
            ) : (
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Role</th>
                    <th scope="col">Since</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.staff.map((p) => (
                    <tr key={p.id}>
                      <th scope="row" className={s.rowHead}>
                        {p.name ?? p.handle ?? 'Unnamed'}
                        {p.handle ? <span className={s.muted}> @{p.handle}</span> : null}
                        {p.id === user.id ? <span className={s.muted}> (you)</span> : null}
                      </th>
                      <td>{p.role === 'admin' ? 'Admin' : 'Curator'}</td>
                      <td className={s.nowrap}>{fmtDate(p.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className={s.panel}>
            <h3 className={s.h3}>Change a role</h3>
            <p className={s.help}>
              Curators approve and feature; admins also run this page. You cannot remove your own
              admin role.
            </p>
            <RoleForm />
          </div>
        </div>
      </Section>

      <Section
        id="redesigns"
        title="Redesign watch drafts"
        lede="Drafts written when a recrawl finds a redesign. Curators publish or dismiss them."
      >
        <div className={s.panel}>
          {redesigns.length === 0 ? (
            <Empty>No drafts waiting.</Empty>
          ) : (
            <ul className={s.list}>
              {redesigns.map((r) => (
                <li key={r.id}>
                  <div>
                    <strong>{r.title}</strong>
                    <div className={s.muted}>
                      <Link href={`/a/${r.app_slug}/history`}>{r.app}</Link> ·{' '}
                      {fmtRatio(r.visual_change)} visual change
                    </div>
                  </div>
                  <span className={`${s.muted} ${s.nowrap}`}>{fmtDate(r.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>
    </div>
  );
}
