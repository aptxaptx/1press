import type { Metadata } from 'next';
import Link from 'next/link';
import type { Sql } from '@1press/db';
import { ITEM_LABELS, itemHref, parseReportReason } from '@1press/community/social';
import k from '@/components/community/kit.module.css';
import { timeAgo } from '@/lib/community/comments';
import { asViewer } from '@/lib/community/db';
import { resolveItems } from '@/lib/community/items';
import { requireCurator } from '../guard';
import { CommentModeration, ReportControls } from './Controls';
import s from './moderation.module.css';

export const metadata: Metadata = { title: 'Moderation', robots: { index: false } };
export const dynamic = 'force-dynamic';

/** Where a comment lives, for links from the queue. Weekly issues and collections use their own routes. */
async function commentTargets(sql: Sql, rows: { item_type: string; item_id: string }[]) {
  const cards = await resolveItems(
    sql,
    rows.map((r) => ({ type: r.item_type, id: String(r.item_id) })),
  );
  const weekly = rows.filter((r) => r.item_type === 'weekly').map((r) => String(r.item_id));
  const slugs = weekly.length
    ? await sql<
        { id: string; slug: string; title: string }[]
      >`select id, slug, title from weekly_issues where id = any(${weekly}::uuid[])`
    : [];
  return (type: string, id: string): { href: string; title: string } => {
    const card = cards.get(`${type}:${id}`);
    if (card) return { href: card.href, title: card.title };
    const w = slugs.find((x) => String(x.id) === id);
    if (w) return { href: itemHref('weekly', id, w.slug), title: w.title };
    return { href: itemHref(type, id), title: ITEM_LABELS[type] ?? type };
  };
}

export default async function ModerationPage() {
  const user = await requireCurator('/community/moderation');
  const data = await asViewer(user, async (sql) => {
    const reports = await sql<Record<string, unknown>[]>`
      select r.id, r.item_type, r.item_id, r.reason, r.created_at, p.handle as reporter,
        c.body as comment_body, c.status as comment_status, c.item_type as c_item_type, c.item_id as c_item_id,
        cp.handle as comment_author
      from reports r
      left join profiles p on p.id = r.user_id
      left join comments c on r.item_type = 'comment' and c.id = r.item_id
      left join profiles cp on cp.id = c.user_id
      where r.status = 'open' order by r.created_at limit 100`;
    const comments = await sql<Record<string, unknown>[]>`
      select c.id, c.item_type, c.item_id, c.body, c.status, c.created_at, p.handle,
        (select count(*) from reports r where r.item_type = 'comment' and r.item_id = c.id and r.status = 'open')::int as open_reports
      from comments c left join profiles p on p.id = c.user_id
      where c.status <> 'removed' order by (c.status = 'hidden') desc, c.created_at desc limit 60`;
    const targets = await commentTargets(sql, [
      ...reports.map((r) => ({
        item_type: String(r.item_type === 'comment' ? (r.c_item_type ?? 'comment') : r.item_type),
        item_id: String(r.item_type === 'comment' ? (r.c_item_id ?? r.item_id) : r.item_id),
      })),
      ...comments.map((c) => ({ item_type: String(c.item_type), item_id: String(c.item_id) })),
    ]);
    return { reports, comments, targets };
  });
  const { reports, comments, targets } = data;

  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Moderation</h1>
        <p className={k.lede}>
          Reports and comments, oldest report first. Hide what breaks the{' '}
          <Link href="/guidelines">guidelines</Link>; every decision is recorded.
        </p>
      </header>

      <section aria-labelledby="reports">
        <h2 id="reports" className={k.h2}>
          Open reports <span className={k.muted}>{reports.length}</span>
        </h2>
        {reports.length ? (
          <ol className={s.list}>
            {reports.map((r) => {
              const isComment = r.item_type === 'comment';
              const target = targets(
                String(isComment ? (r.c_item_type ?? 'comment') : r.item_type),
                String(isComment ? (r.c_item_id ?? r.item_id) : r.item_id),
              );
              const reason = parseReportReason(String(r.reason));
              return (
                <li key={String(r.id)} className={s.entry} data-testid="report">
                  <p className={s.head}>
                    <span className={k.pill}>{reason.label}</span>
                    <span className={k.muted}>
                      {ITEM_LABELS[String(r.item_type)] ?? String(r.item_type)} reported by @
                      {String(r.reporter ?? 'deleted')}{' '}
                      {timeAgo(new Date(r.created_at as string).toISOString())}
                    </span>
                  </p>
                  {reason.note ? <p>“{reason.note}”</p> : null}
                  {isComment ? (
                    <blockquote className={s.quote}>
                      <p>{String(r.comment_body ?? 'Comment no longer exists.')}</p>
                      <footer className={k.muted}>
                        @{String(r.comment_author ?? 'deleted')} on{' '}
                        <Link href={target.href}>{target.title}</Link>
                        {r.comment_status === 'hidden' ? ' · already hidden' : ''}
                      </footer>
                    </blockquote>
                  ) : (
                    <p>
                      <Link href={target.href}>{target.title}</Link>
                    </p>
                  )}
                  <ReportControls
                    id={String(r.id)}
                    isComment={isComment && r.comment_status === 'visible'}
                  />
                </li>
              );
            })}
          </ol>
        ) : (
          <p className={k.muted}>No open reports.</p>
        )}
      </section>

      <section aria-labelledby="comments" className={k.section}>
        <h2 id="comments" className={k.h2}>
          Recent comments
        </h2>
        <ol className={s.list}>
          {comments.map((c) => {
            const target = targets(String(c.item_type), String(c.item_id));
            return (
              <li key={String(c.id)} className={s.entry} data-testid="moderation-comment">
                <p className={s.head}>
                  {c.status === 'hidden' ? <span className={k.pillMuted}>Hidden</span> : null}
                  {Number(c.open_reports) > 0 ? (
                    <span className={k.pill}>{String(c.open_reports)} open reports</span>
                  ) : null}
                  <span className={k.muted}>
                    @{String(c.handle ?? 'deleted')} on{' '}
                    <Link href={target.href}>{target.title}</Link>,{' '}
                    {timeAgo(new Date(c.created_at as string).toISOString())}
                  </span>
                </p>
                <p className={s.body}>{String(c.body)}</p>
                <CommentModeration id={String(c.id)} hidden={c.status === 'hidden'} />
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
