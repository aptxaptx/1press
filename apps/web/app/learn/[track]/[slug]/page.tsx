import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  drillsForLesson,
  findTerm,
  lessonJsonLd,
  lessonNeighbours,
} from '@1press/tools/learn/client';
import { Container } from '@/components/page/Container';
import { Crumbs, JsonLd, absoluteUrl } from '../../_components/Crumbs';
import { renderLessonBlocks } from '../../_components/LessonBody';
import { CompleteBar, LessonProgress } from '../../_components/LessonClient';
import { newGlossaryContext } from '../../_components/Prose';
import { explicitGlossarySlugs } from '../../_lib/glossaryLinks';
import {
  allLessons,
  lessonByKey,
  lessonHref,
  lessonMinutes,
  trackHref,
  trackOf,
} from '../../_lib/data';
import s from '../../learn.module.css';

type Params = { track: string; slug: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return allLessons().map((l) => ({ track: l.track, slug: l.slug }));
}

async function lessonFor(params: Promise<Params>) {
  const { track, slug } = await params;
  return lessonByKey(`${track}/${slug}`);
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const lesson = await lessonFor(params);
  if (!lesson) return {};
  const href = lessonHref(lesson);
  return {
    title: lesson.title,
    description: lesson.summary,
    alternates: { canonical: href },
    openGraph: { type: 'article', title: lesson.title, description: lesson.summary, url: href },
  };
}

export default async function LessonPage({ params }: { params: Promise<Params> }) {
  const lesson = await lessonFor(params);
  if (!lesson) notFound();
  const track = trackOf(lesson);
  const href = lessonHref(lesson);
  const { prev, next } = lessonNeighbours(allLessons(), lesson.key);
  const drills = drillsForLesson(lesson.key);

  // One glossary context per page render: each term is linked once, hand-written links first.
  const ctx = newGlossaryContext(explicitGlossarySlugs(lesson.blocks));
  const body = renderLessonBlocks(lesson.blocks, ctx);
  // Terms the lesson introduces but never names in the text; the rest are already linked inline.
  const terms = lesson.glossary
    .filter((slug) => !ctx.linked.has(slug))
    .map((slug) => findTerm(slug))
    .filter((t) => t !== undefined);
  terms.forEach((t) => ctx.linked.add(t.slug));

  return (
    <Container>
      <JsonLd data={lessonJsonLd(lesson, absoluteUrl(href))} />
      <LessonProgress
        lessonKey={lesson.key}
        quizzes={lesson.quizzes.map((q) => ({ options: q.options }))}
      >
        <article className={s.lesson}>
          <header className={s.lessonHead}>
            <Crumbs
              items={[
                { name: 'Learn', href: '/learn' },
                { name: track.name, href: trackHref(track) },
                { name: lesson.title, href },
              ]}
            />
            <h1 className={s.title}>{lesson.title}</h1>
            <p className={s.lede}>{lesson.summary}</p>
            <p className={s.meta}>
              <span>{lessonMinutes(lesson)} min read</span>
              <span aria-hidden="true">·</span>
              <Link href={trackHref(track)}>{track.name}</Link>
            </p>
          </header>

          <div className={s.prose}>{body}</div>

          {lesson.screens.length > 0 ? (
            <section className={s.screens} aria-labelledby="lesson-screens">
              <h2 id="lesson-screens">In the library</h2>
              <ul>
                {lesson.screens.map((id) => (
                  <li key={id}>
                    <Link href={`/screens/${encodeURIComponent(id)}`}>See screen {id}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <CompleteBar />

          {terms.length > 0 || drills.length > 0 ? (
            <div className={s.lessonExtras}>
              {terms.length > 0 ? (
                <section aria-labelledby="lesson-terms">
                  <h2 id="lesson-terms" className={s.extrasTitle}>
                    More terms
                  </h2>
                  <ul className={s.termList}>
                    {terms.map((t) => (
                      <li key={t.slug}>
                        <Link href={`/glossary/${t.slug}`} className={s.termPill}>
                          {t.term}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {drills.length > 0 ? (
                <section aria-labelledby="lesson-drill">
                  <h2 id="lesson-drill" className={s.extrasTitle}>
                    Practise it
                  </h2>
                  <p className={s.summaryNote}>
                    {drills.length === 1
                      ? 'One taste drill trains'
                      : `${drills.length} taste drills train`}{' '}
                    this principle.
                  </p>
                  <Link href="/learn/drills" className={s.secondaryLink}>
                    Go to the daily drill
                  </Link>
                </section>
              ) : null}
            </div>
          ) : null}

          <nav className={s.pager} aria-label="More lessons">
            {prev ? (
              <Link href={lessonHref(prev)} className={s.pagerLink} rel="prev">
                <span className={s.pagerDir}>Previous</span>
                <span className={s.pagerTitle}>{prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link href={lessonHref(next)} className={`${s.pagerLink} ${s.pagerNext}`} rel="next">
                <span className={s.pagerDir}>Next</span>
                <span className={s.pagerTitle}>{next.title}</span>
              </Link>
            ) : (
              <Link href={trackHref(track)} className={`${s.pagerLink} ${s.pagerNext}`}>
                <span className={s.pagerDir}>End of track</span>
                <span className={s.pagerTitle}>Back to {track.name}</span>
              </Link>
            )}
          </nav>
        </article>
      </LessonProgress>
    </Container>
  );
}
