import type { Metadata } from 'next';
import Link from 'next/link';
import { GLOSSARY, type GlossaryTerm } from '@1press/tools/learn/client';
import { Container } from '@/components/page/Container';
import { JsonLd, absoluteUrl } from '../learn/_components/Crumbs';
import s from './glossary.module.css';

export const metadata: Metadata = {
  title: 'Design glossary',
  description: `${GLOSSARY.length} UI design terms in plain words, from hierarchy and leading to Fitts's law and design tokens, each linked to a lesson.`,
  alternates: { canonical: '/glossary' },
};

function groups(): { letter: string; terms: GlossaryTerm[] }[] {
  const sorted = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
  const out: { letter: string; terms: GlossaryTerm[] }[] = [];
  for (const t of sorted) {
    const letter = t.term[0]?.toUpperCase() ?? '#';
    const last = out[out.length - 1];
    if (last && last.letter === letter) last.terms.push(t);
    else out.push({ letter, terms: [t] });
  }
  return out;
}

export default function GlossaryIndex() {
  const byLetter = groups();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: '1press design glossary',
    url: absoluteUrl('/glossary'),
    hasDefinedTerm: GLOSSARY.map((t) => ({
      '@type': 'DefinedTerm',
      name: t.term,
      url: absoluteUrl(`/glossary/${t.slug}`),
    })),
  };
  return (
    <Container>
      <JsonLd data={jsonLd} />
      <header className={s.head}>
        <h1 className={s.title}>Design glossary</h1>
        <p className={s.lede}>
          The words designers use, in plain language. Every term links to the lesson that teaches
          it. <Link href="/learn">Browse the lessons</Link>.
        </p>
      </header>
      <nav aria-label="Jump to letter" className={s.letters}>
        {byLetter.map((g) => (
          <a key={g.letter} href={`#letter-${g.letter}`}>
            {g.letter}
          </a>
        ))}
      </nav>
      <div className={s.groups}>
        {byLetter.map((g) => (
          <section
            key={g.letter}
            id={`letter-${g.letter}`}
            className={s.group}
            aria-labelledby={`h-${g.letter}`}
          >
            <h2 id={`h-${g.letter}`} className={s.letter}>
              {g.letter}
            </h2>
            <dl className={s.terms}>
              {g.terms.map((t) => (
                <div key={t.slug} className={s.termRow}>
                  <dt>
                    <Link href={`/glossary/${t.slug}`}>{t.term}</Link>
                  </dt>
                  <dd>{t.short}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Container>
  );
}
