import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GLOSSARY, findTerm, glossaryTermJsonLd } from '@1press/tools/learn/client';
import { Container } from '@/components/page/Container';
import { Crumbs, JsonLd, absoluteUrl } from '../../learn/_components/Crumbs';
import { glossaryText, newGlossaryContext } from '../../learn/_components/Prose';
import { allLessons, lessonHref, lessonMinutes, trackOf } from '../../learn/_lib/data';
import s from '../glossary.module.css';

type Params = { term: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return GLOSSARY.map((t) => ({ term: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const term = findTerm((await params).term);
  if (!term) return {};
  return {
    title: `${term.term}: UI design definition`,
    description: term.short,
    alternates: { canonical: `/glossary/${term.slug}` },
  };
}

export default async function TermPage({ params }: { params: Promise<Params> }) {
  const term = findTerm((await params).term);
  if (!term) notFound();
  const href = `/glossary/${term.slug}`;

  // The lesson that teaches the term first, then every other lesson that introduces it.
  const lessons = allLessons();
  const related = lessons.filter((l) => l.key === term.lesson || l.glossary.includes(term.slug));
  related.sort((a, b) => Number(b.key === term.lesson) - Number(a.key === term.lesson));
  const relatedTerms = term.related.map((slug) => findTerm(slug)).filter((t) => t !== undefined);

  // Link other terms in the definition once each, never this term, and never one listed below.
  const ctx = newGlossaryContext(
    relatedTerms.map((t) => t.slug),
    [term.slug],
  );
  const body = glossaryText(term.body, ctx);

  return (
    <Container>
      <JsonLd data={glossaryTermJsonLd(term, absoluteUrl(href))} />
      <article className={s.article}>
        <header className={s.termHead}>
          <Crumbs
            items={[
              { name: 'Glossary', href: '/glossary' },
              { name: term.term, href },
            ]}
          />
          <h1 className={s.title}>{term.term}</h1>
          <p className={s.lede}>{term.short}</p>
          {term.aliases.length > 0 ? (
            <p className={s.aliases}>Also called {term.aliases.join(', ')}.</p>
          ) : null}
        </header>

        <p className={s.body}>{body}</p>

        {related.length > 0 ? (
          <section className={s.section} aria-labelledby="term-lessons">
            <h2 id="term-lessons" className={s.sectionTitle}>
              {related.length === 1 ? 'Lesson' : 'Lessons'}
            </h2>
            <ul className={s.lessonCards}>
              {related.map((l) => (
                <li key={l.key}>
                  <Link href={lessonHref(l)} className={s.lessonCard}>
                    <span className={s.lessonCardTitle}>{l.title}</span>
                    <span className={s.lessonCardSummary}>{l.summary}</span>
                    <span className={s.lessonCardMeta}>
                      {trackOf(l).name} · {lessonMinutes(l)} min
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {relatedTerms.length > 0 ? (
          <section className={s.section} aria-labelledby="term-related">
            <h2 id="term-related" className={s.sectionTitle}>
              Related terms
            </h2>
            <ul className={s.related}>
              {relatedTerms.map((t) => (
                <li key={t.slug}>
                  <Link href={`/glossary/${t.slug}`} className={s.relatedPill}>
                    {t.term}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className={s.back}>
          <Link href="/glossary">All terms</Link>
        </p>
      </article>
    </Container>
  );
}
