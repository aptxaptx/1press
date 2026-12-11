import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container } from '@/components/page/Container';
import { Comments } from '@/components/community/Comments';
import { currentUser } from '@/lib/community/session';
import { getPattern } from '@/lib/library/items';
import s from './page.module.css';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPattern((await params).slug);
  if (!p) return { title: 'Pattern not found' };
  return {
    title: `Comments on ${p.title}`,
    alternates: { canonical: `/p/${p.slug}/comments` },
    robots: { index: false, follow: true },
  };
}

/**
 * Comments for one pattern (P9-03 mounted by main). A route of its own because comments read the
 * session, and the pattern page stays statically generated for the section 31 budgets.
 */
export default async function PatternComments({ params }: Props) {
  const p = await getPattern((await params).slug);
  if (!p) notFound();
  const viewer = await currentUser();
  const path = `/p/${p.slug}/comments`;
  return (
    <Container>
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/library">Library</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/p/${p.slug}`}>{p.title}</Link>
      </nav>
      <div className={s.head}>
        <img src={p.displayUrl} alt={p.altText} width={160} height={100} className={s.thumb} />
        <div>
          <h1 className={s.title}>{p.title}</h1>
          <p className={s.meta}>
            A pattern from {p.app.name}. <Link href={`/p/${p.slug}`}>Back to the pattern</Link>
          </p>
        </div>
      </div>
      <Comments itemType="pattern" itemId={p.id} viewer={viewer} path={path} />
    </Container>
  );
}
