import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { embeddedScreenIds, excerpt, parseMarkdown } from '@1press/community/markdown';
import { AddToCollection } from '@/components/community/AddToCollection';
import { Comments } from '@/components/community/Comments';
import k from '@/components/community/kit.module.css';
import { Markdown } from '@/components/community/Markdown';
import { SaveButton } from '@/components/community/SaveButton';
import { asAnon, asViewer } from '@/lib/community/db';
import { socialState } from '@/lib/community/items';
import { currentUser, isCurator } from '@/lib/community/session';
import { embeddedScreens, issueByParam, issueDate, listIssues } from '@/lib/community/weekly';
import { site } from '@/lib/site';
import s from '../weekly.module.css';

type Props = { params: Promise<{ issue: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { issue: param } = await params;
  const issue = await asAnon((sql) => issueByParam(sql, decodeURIComponent(param)));
  if (!issue) return { title: 'Issue not found', robots: { index: false } };
  const description = issue.summary ?? excerpt(issue.body, 155);
  return {
    title: `${issue.title} (weekly #${issue.number})`,
    description,
    alternates: { canonical: `/weekly/${issue.slug}` },
    openGraph: { title: issue.title, description, type: 'article', url: `/weekly/${issue.slug}` },
  };
}

export default async function IssuePage({ params }: Props) {
  const { issue: param } = await params;
  const viewer = await currentUser();
  // Curators can preview drafts; everyone else reads published issues only (weekly_read RLS).
  const issue = await asViewer(viewer, (sql) => issueByParam(sql, decodeURIComponent(param)));
  if (!issue) notFound();
  const blocks = parseMarkdown(issue.body);
  const ids = embeddedScreenIds(blocks);
  const [screens, social, all] = await Promise.all([
    asViewer(viewer, (sql) => embeddedScreens(sql, ids)),
    asViewer(viewer, (sql) =>
      socialState(
        sql,
        ids.map((id) => ({ type: 'screen', id })),
        viewer?.id ?? null,
      ),
    ),
    asAnon((sql) => listIssues(sql, { publishedOnly: true })),
  ]);
  const idx = all.findIndex((i) => i.id === issue.id);
  const newer = idx > 0 ? all[idx - 1] : undefined;
  const older = idx >= 0 ? all[idx + 1] : undefined;
  const path = `/weekly/${issue.slug}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: issue.title,
    description: issue.summary ?? excerpt(issue.body, 155),
    datePublished: issue.publishedAt ?? undefined,
    url: `${site.url}${path}`,
    ...(issue.authorName ? { author: { '@type': 'Person', name: issue.authorName } } : {}),
    publisher: { '@type': 'Organization', name: '1press' },
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Weekly breakdown', item: `${site.url}/weekly` },
      { '@type': 'ListItem', position: 2, name: issue.title, item: `${site.url}${path}` },
    ],
  };

  return (
    <div className={k.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([jsonLd, crumbs]).replace(/</g, '\\u003c'),
        }}
      />
      <nav
        aria-label="Breadcrumb"
        className={`${k.small} ${k.muted}`}
        style={{ marginBottom: 'var(--space-4)' }}
      >
        <Link href="/weekly">Weekly breakdown</Link> /{' '}
        <span aria-current="page">Issue {issue.number}</span>
      </nav>
      <article className={s.article}>
        <header className={k.header}>
          {!issue.publishedAt && isCurator(viewer) ? (
            <p className={k.notice}>
              Draft preview. <Link href={`/community/weekly/${issue.id}`}>Edit or publish</Link>.
            </p>
          ) : null}
          <p className={s.num}>Issue {issue.number}</p>
          <h1 className={k.title}>{issue.title}</h1>
          {issue.summary ? <p className={k.lede}>{issue.summary}</p> : null}
          <p className={s.byline}>
            {issue.authorName ? (
              <span>
                By{' '}
                {issue.authorHandle ? (
                  <Link href={`/@${issue.authorHandle}`}>{issue.authorName}</Link>
                ) : (
                  issue.authorName
                )}
              </span>
            ) : null}
            <time dateTime={issue.publishedAt ?? undefined}>{issueDate(issue.publishedAt)}</time>
            {issue.appName && issue.appSlug ? (
              <span>
                About <Link href={`/a/${issue.appSlug}`}>{issue.appName}</Link>
              </span>
            ) : null}
          </p>
        </header>
        <Markdown
          blocks={blocks}
          screens={screens}
          screenActions={(sc) => {
            const st = social.get(`screen:${sc.id}`)!;
            return (
              <>
                <SaveButton
                  itemType="screen"
                  itemId={sc.id}
                  initial={st.saved}
                  count={st.saves}
                  signedIn={Boolean(viewer)}
                  label={`${sc.appName ?? 'Library'} screen`}
                />
                <AddToCollection
                  itemType="screen"
                  itemId={sc.id}
                  signedIn={Boolean(viewer)}
                  label={`${sc.appName ?? 'Library'} screen`}
                />
              </>
            );
          }}
        />
      </article>
      <nav aria-label="More issues" className={s.pager}>
        {older ? (
          <Link href={`/weekly/${older.slug}`} rel="prev">
            Issue {older.number}: {older.title}
          </Link>
        ) : (
          <span />
        )}
        {newer ? (
          <Link href={`/weekly/${newer.slug}`} rel="next">
            Issue {newer.number}: {newer.title}
          </Link>
        ) : (
          <Link href="/weekly">All issues</Link>
        )}
      </nav>
      {issue.publishedAt ? (
        <Comments itemType="weekly" itemId={issue.id} viewer={viewer} path={path} />
      ) : null}
    </div>
  );
}
