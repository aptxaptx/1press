import type { Metadata } from 'next';
import Link from 'next/link';
import { lessonsByTrack } from '@1press/tools/learn/client';
import { Container } from '@/components/page/Container';
import { JsonLd, absoluteUrl } from './_components/Crumbs';
import { LearnSummary, LessonTick, TrackCount } from './_components/ProgressWidgets';
import { allLessons, lessonCatalog, lessonHref, lessonMinutes, trackHref } from './_lib/data';
import s from './learn.module.css';

export const metadata: Metadata = {
  title: 'Learn UI design',
  description:
    'Short lessons on visual hierarchy, typography, color, spacing, Gestalt, the laws of UX and more, each illustrated with real interfaces and a quiz. Three to five minutes each.',
  alternates: { canonical: '/learn' },
};

export default function LearnIndex() {
  const groups = lessonsByTrack(allLessons()).filter((g) => g.lessons.length > 0);
  const catalog = lessonCatalog();
  const total = catalog.length;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '1press design lessons',
    numberOfItems: total,
    itemListElement: groups
      .flatMap((g) => g.lessons)
      .map((l, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: l.title,
        url: absoluteUrl(lessonHref(l)),
      })),
  };

  return (
    <Container>
      <JsonLd data={jsonLd} />
      <header className={s.head}>
        <h1 className={s.title}>Learn why good design works</h1>
        <p className={s.lede}>
          {total} short lessons, three to five minutes each. One principle per lesson, a do and a
          don’t, and a quiz at the end. Then a one-minute drill a day to train your eye.
        </p>
      </header>

      <div className={s.indexLayout}>
        <div className={s.tracks}>
          {groups.map(({ track, lessons }) => (
            <section key={track.slug} className={s.track} aria-labelledby={`track-${track.slug}`}>
              <div className={s.trackHead}>
                <h2 id={`track-${track.slug}`} className={s.trackTitle}>
                  <Link href={trackHref(track)}>{track.name}</Link>
                </h2>
                <TrackCount keys={lessons.map((l) => l.key)} />
              </div>
              <p className={s.trackDesc}>{track.description}</p>
              <ol className={s.lessonList}>
                {lessons.map((l) => (
                  <li key={l.key} className={s.lessonItem}>
                    <LessonTick lessonKey={l.key} />
                    <Link href={lessonHref(l)} className={s.lessonLink}>
                      {l.title}
                    </Link>
                    <span className={s.lessonMin}>{lessonMinutes(l)} min</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
        <aside className={s.aside}>
          <LearnSummary catalog={catalog} />
          <section className={s.asideCard} aria-labelledby="learn-glossary">
            <h2 id="learn-glossary" className={s.summaryTitle}>
              Glossary
            </h2>
            <p className={s.summaryNote}>
              Plain definitions of the words designers use, linked from every lesson.
            </p>
            <Link href="/glossary" className={s.secondaryLink}>
              Browse the glossary
            </Link>
          </section>
        </aside>
      </div>
    </Container>
  );
}
