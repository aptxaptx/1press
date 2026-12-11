/**
 * Weekly breakdowns (P9-06, CLAUDE.md sections 18 and 24): slugs, recipient rules and the send
 * that renders one 'weekly' email per subscribed member into email_outbox. Every email has one
 * link (the issue) and one unsubscribe link (signed for kind 'weekly').
 */
import type { Sql } from '@1press/db';
import { excerpt } from './markdown';
import { signUnsubscribe } from './notifications';
import { renderEmail } from './email/templates';
import { unsubscribeUrls } from './outbox';

export const WEEKLY_KIND = 'weekly';

export function slugify(text: string, max = 60): string {
  const s = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, max).replace(/-+$/, '');
}

/** Issue slug: the number first so it is unique and sorts, then the title. */
export function weeklySlug(number: number, title: string): string {
  const t = slugify(title, 50);
  return t ? `${number}-${t}` : String(number);
}

/** `/weekly/12-linear` and `/weekly/12` both find issue 12. */
export function issueNumberFromParam(param: string): number | null {
  const m = /^(\d{1,6})(?:-[a-z0-9-]*)?$/.exec(param);
  return m ? Number(m[1]) : null;
}

export interface WeeklyReader {
  email: string | null;
  emailOptIn: boolean;
  unsubscribed: readonly string[];
}

/** A member gets the weekly when they have an email, kept email on, and did not unsubscribe. */
export function isWeeklyRecipient(r: WeeklyReader): boolean {
  if (!r.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return false;
  if (!r.emailOptIn) return false;
  return !r.unsubscribed.includes('all') && !r.unsubscribed.includes(WEEKLY_KIND);
}

export interface WeeklyIssueInput {
  id: string;
  number: number;
  slug: string;
  title: string;
  body: string;
  summary: string | null;
  appName: string | null;
  authorName: string | null;
}

export function renderWeekly(
  issue: WeeklyIssueInput,
  userId: string,
  opts: { origin: string; secret: string },
) {
  const token = signUnsubscribe(userId, WEEKLY_KIND, opts.secret);
  const origin = opts.origin.replace(/\/+$/, '');
  const urls = unsubscribeUrls(origin, token);
  const email = renderEmail(
    'weekly',
    {
      issueNumber: issue.number,
      title: issue.title,
      slug: issue.slug,
      appName: issue.appName ?? 'a standout app',
      excerpt: issue.summary?.trim() || excerpt(issue.body, 280),
      authorName: issue.authorName ?? undefined,
    },
    { origin, unsubscribeUrl: urls.page },
  );
  return {
    ...email,
    headers: { ...email.headers, 'List-Unsubscribe': `<${urls.oneClick}>` },
    token,
  };
}

export type SendWeeklyResult =
  { ok: true; recipients: number; skipped: number } | { ok: false; error: string };

/**
 * Queue the issue for every subscribed member, once. Runs as the server (service role): it
 * reads auth emails and writes email_outbox. Locks the issue row so two curators pressing send
 * at once queue one batch.
 */
export async function sendWeekly(
  sql: Sql,
  issueId: string,
  opts: { origin: string; secret: string },
): Promise<SendWeeklyResult> {
  return sql.begin(async (tx) => {
    const [issue] = await tx<Record<string, unknown>[]>`
      select w.id, w.number, w.slug, w.title, w.body, w.summary, w.published_at, w.sent_at,
        a.name as app_name, coalesce(p.name, p.handle) as author_name
      from weekly_issues w left join apps a on a.id = w.app_id left join profiles p on p.id = w.author_id
      where w.id = ${issueId} for update of w`;
    if (!issue) return { ok: false as const, error: 'Issue not found.' };
    if (!issue.published_at || new Date(issue.published_at as string) > new Date()) {
      return { ok: false as const, error: 'Publish the issue before sending it.' };
    }
    if (issue.sent_at) return { ok: false as const, error: 'This issue was already sent.' };
    const readers = await tx<
      { id: string; email: string | null; email_opt_in: boolean; email_unsubscribed: string[] }[]
    >`select p.id, u.email, p.email_opt_in, p.email_unsubscribed
      from profiles p join auth.users u on u.id = p.id order by p.created_at`;
    const input: WeeklyIssueInput = {
      id: String(issue.id),
      number: Number(issue.number),
      slug: String(issue.slug),
      title: String(issue.title),
      body: String(issue.body),
      summary: (issue.summary as string | null) ?? null,
      appName: (issue.app_name as string | null) ?? null,
      authorName: (issue.author_name as string | null) ?? null,
    };
    let recipients = 0;
    let skipped = 0;
    for (const r of readers) {
      if (
        !isWeeklyRecipient({
          email: r.email,
          emailOptIn: r.email_opt_in,
          unsubscribed: r.email_unsubscribed ?? [],
        })
      ) {
        skipped++;
        continue;
      }
      const e = renderWeekly(input, r.id, opts);
      await tx`insert into email_outbox (user_id, to_email, kind, subject, html, text, unsubscribe_token, headers)
        values (${r.id}, ${r.email!}, ${WEEKLY_KIND}, ${e.subject}, ${e.html}, ${e.text}, ${e.token},
          ${tx.json(e.headers)})`;
      recipients++;
    }
    await tx`update weekly_issues set sent_at = now(), recipients = ${recipients} where id = ${issueId}`;
    return { ok: true as const, recipients, skipped };
  }) as Promise<SendWeeklyResult>;
}
