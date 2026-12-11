import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TRACKS, findTrack } from '@1press/tools/learn/client';
import { Container } from '@/components/page/Container';
import { Crumbs } from '../_components/Crumbs';
import { LessonTick, TrackCount } from '../_components/ProgressWidgets';
import { allLessons, lessonHref, lessonMinutes, trackHref } from '../_lib/data';
import s from '../learn.module.css';

type Params = { track: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  const lessons = allLessons();
  return TRACKS.filter((t) => lessons.some((l) => l.track === t.slug)).map((t) => ({
    track: t.slug,
  }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const track = findTrack((await params).track);
  if (!track) return {};
  return {
    title: `${track.name}: design lessons`,
    description: track.description,
    alternates: { canonical: trackHref(track) },
  };
}

export default async function TrackPage({ params }: { params: Promise<Params> }) {
  const track = findTrack((await params).track);
  if (!track) notFound();
  const lessons = allLessons().filter((l) => l.track === track.slug);
  if (lessons.length === 0) notFound();
  const minutes = lessons.reduce((sum, l) => sum + lessonMinutes(l), 0);

  return (
    <Container>
      <header className={s.head}>
        <Crumbs
          items={[
            { name: 'Learn', href: '/learn' },
            { name: track.name, href: trackHref(track) },
          ]}
        />
        <h1 className={s.title}>{track.name}</h1>
        <p className={s.lede}>{track.description}</p>
        <p className={s.meta}>
          <TrackCount keys={lessons.map((l) => l.key)} />
          <span aria-hidden="true">·</span>
          <span>About {minutes} minutes in all</span>
        </p>
      </header>

      <ol className={s.trackLessons}>
        {lessons.map((l, i) => (
          <li key={l.key} className={s.trackLesson}>
            <span className={s.trackNumber} aria-hidden="true">
              {i + 1}
            </span>
            <div className={s.trackLessonBody}>
              <h2 className={s.trackLessonTitle}>
                <Link href={lessonHref(l)}>{l.title}</Link>
              </h2>
              <p className={s.trackLessonSummary}>{l.summary}</p>
              <p className={s.lessonMin}>{lessonMinutes(l)} min read</p>
            </div>
            <LessonTick lessonKey={l.key} />
          </li>
        ))}
      </ol>
    </Container>
  );
}
