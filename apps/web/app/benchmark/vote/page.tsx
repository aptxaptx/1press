import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { BRIEFS, getBrief } from '@1press/taste/benchmark/briefs';
import { monthName } from '@1press/taste/benchmark/report';
import { PairIllustration } from '@/components/benchmark/PairIllustration';
import { VoteClient } from '@/components/benchmark/VoteClient';
import s from '@/components/benchmark/benchmark.module.css';
import { pickPair, votingMonth } from '@/lib/benchmark/store';
import { sealPair } from '@/lib/benchmark/token';
import { getVoter, mayVote } from '@/lib/benchmark/voter';

export const metadata: Metadata = {
  title: 'Vote blind · 1press benchmark',
  description: 'Pick the better of two AI-built screens. Labels stay hidden until you vote.',
  robots: { index: false },
};

function Message({ title, body }: { title: string; body: string }) {
  return (
    <section className={`${s.card} ${s.empty}`}>
      <PairIllustration />
      <div>
        <h2 className={s.h2}>{title}</h2>
        <p className={s.muted}>{body}</p>
        <div className={s.actions}>
          <Link className={s.secondary} href="/benchmark">
            See the leaderboard
          </Link>
        </div>
      </div>
    </section>
  );
}

export default async function VotePage() {
  await connection();
  const month = await votingMonth();
  const voter = await getVoter();
  let body: React.ReactNode;
  if (!month) {
    body = (
      <Message
        title="Voting is closed"
        body="The next round opens when this month's screens are built."
      />
    );
  } else if (!mayVote(month, voter)) {
    body = (
      <Message
        title="Curators are voting in the pilot"
        body="Before launch, only 1press curators vote, and results are labeled as a pilot. Public voting opens at launch."
      />
    );
  } else {
    const pair = await pickPair(month.month, voter.keys);
    if (!pair) {
      body = (
        <Message
          title="You have judged every pair"
          body="Thank you. Results publish when the month closes."
        />
      );
    } else {
      const token = sealPair(
        Math.random() < 0.5
          ? { l: pair.a, r: pair.b, m: month.month }
          : { l: pair.b, r: pair.a, m: month.month },
      );
      const brief = getBrief(pair.brief);
      const briefs = Object.fromEntries(
        BRIEFS.map((b) => [b.slug, { title: b.title, job: b.job }]),
      );
      body = (
        <VoteClient
          token={token}
          briefTitle={brief?.title ?? 'Screen'}
          briefJob={brief?.job ?? ''}
          briefs={briefs}
        />
      );
    }
  }
  return (
    <main className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>Vote blind</h1>
        <p className={s.lede}>
          Two screens, same brief, labels hidden. Pick the better one.
          {month ? ` ${monthName(month.month)}${month.is_pilot ? ', curator pilot' : ''}.` : ''}
        </p>
      </header>
      {body}
    </main>
  );
}
