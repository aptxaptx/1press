import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ButtonLink } from '@1press/ui';
import { roast } from '@1press/tools/check/roast';
import { Container } from '@/components/page/Container';
import { CheckResult } from '../CheckResult';
import { readSharedCheck } from '../_lib/store';
import { tasteChoices } from '../_lib/tastes';
import s from '../check.module.css';
import { site } from '@/lib/site';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const check = await readSharedCheck(id);
  const robots = { index: false, follow: true };
  if (!check) return { title: 'Taste check not found', robots };
  return {
    title: `Taste check: ${check.result.score}/100`,
    description: `A shared 1press taste check that scored ${check.result.score}/100 with ${check.result.marks.length} marks, a roast and a fix prompt.`,
    alternates: { canonical: `/check/${check.id}` },
    robots,
  };
}

export default async function SharedCheckPage({ params }: Props) {
  const { id } = await params;
  const check = await readSharedCheck(id);
  if (!check) notFound();
  const date = check.createdAt ? new Date(check.createdAt) : null;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Taste checker', item: `${site.url}/check` },
      {
        '@type': 'ListItem',
        position: 2,
        name: `Shared check ${check.result.score}/100`,
        item: `${site.url}/check/${check.id}`,
      },
    ],
  };
  return (
    <Container>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className={s.head}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <Link href="/check">Taste checker</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Shared check</span>
        </nav>
        <h1 className={s.title}>Shared taste check</h1>
        <p className={s.summary}>
          {date && !Number.isNaN(date.getTime())
            ? `Checked on ${date.toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}. `
            : null}
          Only the score and marks were saved; the code was not.
        </p>
      </header>
      <CheckResult
        result={check.result}
        roast={check.roast ?? roast(check.result)}
        tastes={tasteChoices()}
      />
      <div className={s.cta}>
        <ButtonLink href="/check" variant="primary">
          Check your own code
        </ButtonLink>
      </div>
    </Container>
  );
}
