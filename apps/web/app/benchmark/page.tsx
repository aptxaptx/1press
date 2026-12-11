import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { BRIEFS } from '@1press/taste/benchmark/briefs';
import { monthName } from '@1press/taste/benchmark/report';
import { BriefList, Methodology } from '@/components/benchmark/Briefs';
import { Headline, LeaderboardTables } from '@/components/benchmark/Leaderboard';
import { PairIllustration } from '@/components/benchmark/PairIllustration';
import s from '@/components/benchmark/benchmark.module.css';
import { listMonths, monthLeaderboard, votesSoFar } from '@/lib/benchmark/store';

export const metadata: Metadata = {
  title: 'AI taste leaderboard · 1press',
  description: `Each month AI models build the same ${BRIEFS.length} screens with and without 1press, and people vote blind on which is better. Win rates, intervals and raw data.`,
  alternates: { canonical: '/benchmark' },
};

export default async function BenchmarkPage() {
  await connection();
  const months = await listMonths();
  const latestClosed = months.find((m) => m.status === 'closed') ?? null;
  const voting = months.find((m) => m.status === 'voting') ?? null;
  const board = latestClosed ? await monthLeaderboard(latestClosed) : null;
  const votes = voting ? await votesSoFar(voting.month) : 0;

  return (
    <main className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>AI taste leaderboard</h1>
        <p className={s.lede}>
          Each month, AI models build the same {BRIEFS.length} screens with and without 1press.
          People vote blind on which one is better.
        </p>
      </header>

      {board && latestClosed ? (
        <section aria-labelledby="results">
          <h2 id="results" className={s.h2}>
            {monthName(latestClosed.month)}
          </h2>
          <Headline board={board} isPilot={latestClosed.is_pilot} />
          <div className={s.section}>
            <LeaderboardTables board={board} />
          </div>
          <div className={s.actions}>
            <Link className={s.link} href={`/benchmark/${latestClosed.month}`}>
              Read the {monthName(latestClosed.month)} report
            </Link>
            <a className={s.link} href={`/benchmark/${latestClosed.month}/data.csv`} download>
              Download the raw votes (CSV)
            </a>
          </div>
        </section>
      ) : (
        <section className={`${s.card} ${s.empty}`} aria-labelledby="empty">
          <PairIllustration />
          <div>
            <h2 id="empty" className={s.h2}>
              The first leaderboard is on its way
            </h2>
            <p className={s.muted}>
              Results publish when the first voting month closes. Until launch, 1press curators vote
              in a clearly labeled pilot, and public numbers come only from real blind votes.
            </p>
          </div>
        </section>
      )}

      {voting ? (
        <section className={s.section} aria-labelledby="vote">
          <div className={s.card}>
            <h2 id="vote" className={s.h2}>
              Voting is open for {monthName(voting.month)}
            </h2>
            <p className={s.muted}>
              {voting.is_pilot ? 'Curator pilot. ' : ''}
              {votes} votes so far. Pick the better screen in each pair; the models are revealed
              after you vote.
            </p>
            <div className={s.actions}>
              <Link className={s.primary} href="/benchmark/vote">
                Vote on pairs
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <section className={s.section} aria-labelledby="how">
        <h2 id="how" className={s.h2}>
          How it works
        </h2>
        <Methodology />
      </section>

      <section className={s.section} aria-labelledby="briefs">
        <h2 id="briefs" className={s.h2}>
          The {BRIEFS.length} briefs
        </h2>
        <BriefList />
      </section>

      {months.some((m) => m.status === 'closed') ? (
        <section className={s.section} aria-labelledby="archive">
          <h2 id="archive" className={s.h2}>
            Past months
          </h2>
          <ul className={s.archive}>
            {months
              .filter((m) => m.status === 'closed')
              .map((m) => (
                <li key={m.month}>
                  <Link className={s.secondary} href={`/benchmark/${m.month}`}>
                    {monthName(m.month)}
                    {m.is_pilot ? ' (pilot)' : ''}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
