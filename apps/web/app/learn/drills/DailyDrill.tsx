'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  DRILLS,
  dailyDrillIndex,
  displayStreak,
  recordDrill,
  type Drill,
} from '@1press/tools/learn/client';
import { DrillPreview } from '../_components/DrillPreview';
import { Check } from '../_components/LessonClient';
import { useProgress, useToday } from '../_lib/progress';
import { syncInBackground } from '../_lib/save';
import s from '../learn.module.css';

type Side = 'a' | 'b';

function days(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/**
 * The one-minute daily drill: two versions of the same piece of UI, pick the better one, see why.
 * Today's drill is the same for everyone (dailyDrillIndex on the UTC day); "Another drill" walks
 * on through the set. Any answer on a day counts toward the streak.
 */
export function DailyDrill({ lessonTitles }: { lessonTitles: Record<string, string> }) {
  const today = useToday();
  const { progress, ready, update } = useProgress();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<Side | null>(null);

  if (!today || !ready) {
    return (
      <div className={s.drill} aria-busy="true">
        <p className={s.summaryNote}>Loading today’s drill…</p>
      </div>
    );
  }

  const drill = DRILLS[(dailyDrillIndex(today, DRILLS.length) + offset) % DRILLS.length] as Drill;
  const streak = displayStreak(progress.streak, today);
  const isToday = offset === 0;

  function choose(side: Side) {
    if (picked || !today) return;
    setPicked(side);
    const next = update((p) => recordDrill(p, drill.id, side === drill.better, today));
    syncInBackground(next);
  }

  function another() {
    setOffset((o) => o + 1);
    setPicked(null);
  }

  const right = picked !== null && picked === drill.better;
  const lessonTitle = lessonTitles[drill.principle];

  return (
    <div className={s.drill}>
      <div className={s.drillTop}>
        <p className={s.drillWhich}>{isToday ? 'Today’s drill' : `Practice drill ${offset + 1}`}</p>
        <p className={s.streak} data-testid="drill-streak">
          Streak: <strong>{days(streak)}</strong>
          {progress.streak.longest > streak ? (
            <span className={s.streakBest}> · best {days(progress.streak.longest)}</span>
          ) : null}
        </p>
      </div>

      <h2 className={s.drillPrompt} id="drill-prompt">
        {drill.prompt}
      </h2>

      <div className={s.drillChoices} role="group" aria-labelledby="drill-prompt">
        {(['a', 'b'] as const).map((side) => {
          const variant = drill[side];
          const letter = side.toUpperCase();
          const state =
            picked === null
              ? ''
              : side === drill.better
                ? s.choiceBetter
                : side === picked
                  ? s.choiceWorse
                  : s.choiceDim;
          return (
            <div key={side} className={`${s.choice} ${state}`}>
              <div className={s.choiceStage}>
                <DrillPreview spec={variant.spec} />
              </div>
              <div className={s.choiceFoot}>
                {picked === null ? (
                  <button type="button" className={s.choiceButton} onClick={() => choose(side)}>
                    Choose version {letter}
                  </button>
                ) : (
                  <p className={s.choiceResult}>
                    {side === drill.better ? <Check /> : null}
                    <span>
                      Version {letter}: {variant.label}
                      {side === drill.better ? ' (better)' : ''}
                    </span>
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div aria-live="polite" className={s.drillResult}>
        {picked ? (
          <>
            <p className={right ? s.feedbackRight : s.feedbackWrong}>
              {right ? 'Right.' : 'Not this time.'} Version {drill.better.toUpperCase()} is better.
            </p>
            <p>{drill.why}</p>
            <p className={s.drillStreakNote}>
              {streak > 0
                ? `Your streak is ${days(streak)}. Come back tomorrow to keep it going.`
                : null}
            </p>
            <div className={s.drillActions}>
              <button type="button" className={s.primaryButton} onClick={another}>
                Another drill
              </button>
              {lessonTitle ? (
                <Link href={`/learn/${drill.principle}`} className={s.secondaryLink}>
                  Read the lesson: {lessonTitle}
                </Link>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
