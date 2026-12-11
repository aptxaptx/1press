'use client';

import Link from 'next/link';
import {
  BADGES,
  displayStreak,
  earnedBadges,
  type LessonCatalog,
} from '@1press/tools/learn/client';
import { useProgress, useToday } from '../_lib/progress';
import s from '../learn.module.css';
import { Check } from './LessonClient';

/** A tick next to a lesson once it is complete on this device. Reserves its space to avoid layout shift. */
export function LessonTick({ lessonKey }: { lessonKey: string }) {
  const { progress, ready } = useProgress();
  const done = ready && Boolean(progress.completed[lessonKey]);
  return (
    <span
      className={`${s.tick} ${done ? s.tickDone : ''}`}
      data-completed={done ? 'true' : undefined}
    >
      {done ? (
        <>
          <Check />
          <span className="visually-hidden">Completed</span>
        </>
      ) : null}
    </span>
  );
}

/** "2 of 5 done" for a track. */
export function TrackCount({ keys }: { keys: string[] }) {
  const { progress, ready } = useProgress();
  const done = ready ? keys.filter((k) => progress.completed[k]).length : 0;
  return (
    <span className={s.trackCount}>
      {ready && done > 0
        ? `${done} of ${keys.length} done`
        : `${keys.length} ${keys.length === 1 ? 'lesson' : 'lessons'}`}
    </span>
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Lessons finished, drill streak and badges, from local progress. */
export function LearnSummary({ catalog }: { catalog: LessonCatalog }) {
  const { progress, ready } = useProgress();
  const today = useToday();
  const done = ready ? catalog.filter((l) => progress.completed[l.key]).length : 0;
  const streak = ready && today ? displayStreak(progress.streak, today) : 0;
  const badges = ready ? earnedBadges(progress, catalog) : [];

  return (
    <section className={s.summary} aria-labelledby="learn-progress">
      <h2 id="learn-progress" className={s.summaryTitle}>
        Your progress
      </h2>
      <dl className={s.stats}>
        <div className={s.stat}>
          <dt>Lessons</dt>
          <dd>
            <span className={s.statValue}>{ready ? done : '–'}</span>
            <span className={s.statOf}> of {catalog.length}</span>
          </dd>
        </div>
        <div className={s.stat}>
          <dt>Drill streak</dt>
          <dd>
            <span className={s.statValue}>{ready ? streak : '–'}</span>
            <span className={s.statOf}> {streak === 1 ? 'day' : 'days'}</span>
          </dd>
        </div>
        <div className={s.stat}>
          <dt>Badges</dt>
          <dd>
            <span className={s.statValue}>{ready ? badges.length : '–'}</span>
            <span className={s.statOf}> of {BADGES.length}</span>
          </dd>
        </div>
      </dl>
      {badges.length > 0 ? (
        <ul className={s.badges} aria-label="Badges earned">
          {badges.map((b) => (
            <li key={b.id} className={s.badge} title={b.description}>
              {b.name}
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.summaryNote}>
          {ready && done > 0
            ? `${plural(done, 'lesson', 'lessons')} done. Finish a track or keep a seven day drill streak to earn a badge.`
            : 'Progress is saved on this device. Sign in to keep it across devices.'}
        </p>
      )}
      <Link href="/learn/drills" className={s.primaryLink}>
        {ready && today && progress.streak.lastDay === today
          ? 'Practise another drill'
          : 'Do today’s drill'}
      </Link>
    </section>
  );
}
