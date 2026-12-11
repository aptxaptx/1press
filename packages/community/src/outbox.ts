/**
 * Email outbox (P6-09 notification emails, P9-07 lifecycle emails; CLAUDE.md section 24).
 *
 * queueEmails() turns pending notifications into email_outbox rows and adds lifecycle emails
 * (welcome with MCP install, first-pull follow-up, monthly benchmark), each once per person,
 * recorded in lifecycle_emails. Creator milestones are pull_milestone notifications, so they
 * travel the notification path. Every email has one link and one unsubscribe, and unsubscribes
 * (per kind, per group or 'all') are honored before anything is queued.
 *
 * sendQueued() delivers queued rows through a Sender: Resend when RESEND_API_KEY is set, otherwise
 * rows stay in the local outbox (status 'queued'), readable by admins.
 *
 * Runs on the owner connection (no RLS): it is a trusted server job.
 */
import type { Sql } from '@1press/db';
import type { BenchmarkData, EmailDataMap, EmailKind, RenderedEmail } from './email/index';
import { renderEmail } from './email/index';
import {
  emailGroup,
  EMAIL_KINDS,
  isNotificationKind,
  shouldEmail,
  signUnsubscribe,
  type NotificationPayload,
} from './notifications';

export interface OutboxOptions {
  /** Site origin for links, e.g. https://1press.com */
  origin: string;
  /** HMAC secret for unsubscribe tokens. */
  secret: string;
  now?: Date;
  /** Max notifications handled per run. */
  limit?: number;
  /** New accounts younger than this get a welcome email (days). */
  welcomeWindowDays?: number;
  /** Lifecycle kinds to run; default all. */
  lifecycle?: readonly LifecycleKind[];
}

export type LifecycleKind = 'welcome' | 'first_pull' | 'benchmark';

export interface OutboxReport {
  notifications: { queued: number; skipped: number };
  welcome: { queued: number; skipped: number };
  first_pull: { queued: number; skipped: number };
  benchmark: { queued: number; skipped: number; month: string | null };
}

/** The page link (body) and the one-click endpoint (List-Unsubscribe header). */
export function unsubscribeUrls(origin: string, token: string): { page: string; oneClick: string } {
  const o = origin.replace(/\/+$/, '');
  const t = encodeURIComponent(token);
  return { page: `${o}/unsubscribe?token=${t}`, oneClick: `${o}/unsubscribe/one-click?token=${t}` };
}

/** Lifecycle emails: unsubscribe key and whether they respect profiles.email_opt_in. */
function lifecycleAllowed(kind: string, unsubscribed: readonly string[], optIn: boolean): boolean {
  if (kind === 'welcome') return !unsubscribed.includes('all');
  if (!optIn) return false;
  return !unsubscribed.includes('all') && !unsubscribed.includes(kind);
}

interface Recipient {
  id: string;
  email: string | null;
  name: string | null;
  email_unsubscribed: string[];
  email_opt_in: boolean;
}

/** Map a notification to its email template and data, or null when it has no email. */
export function emailForNotification(
  kind: string,
  p: NotificationPayload,
): { [K in EmailKind]: { kind: K; data: EmailDataMap[K] } }[EmailKind] | null {
  if (!isNotificationKind(kind) || !EMAIL_KINDS.includes(kind)) return null;
  const itemType = p.itemType === 'system' ? 'system' : 'pattern';
  switch (kind) {
    case 'comment':
      if (!p.slug) return null;
      return {
        kind: 'comment',
        data: {
          authorName: p.name ?? undefined,
          authorHandle: p.handle ?? undefined,
          itemTitle: p.title ?? (itemType === 'system' ? 'your design system' : 'your pattern'),
          itemType,
          slug: p.slug,
        },
      };
    case 'creator_approved':
      return { kind: 'creator_approved', data: {} };
    case 'featured':
      if (!p.slug) return null;
      return {
        kind: 'featured',
        data: { itemTitle: p.title ?? 'Your work', itemType, slug: p.slug },
      };
    case 'pull_milestone':
      return { kind: 'pull_milestone', data: { milestone: p.milestone ?? p.total ?? 0 } };
    case 'claim_approved':
      return { kind: 'claim_approved', data: { domain: p.domain } };
    case 'pattern_approved':
    case 'pattern_changes':
    case 'pattern_rejected':
      if (!p.itemId) return null;
      return {
        kind: 'pattern_review',
        data: {
          decision:
            kind === 'pattern_approved'
              ? 'approved'
              : kind === 'pattern_changes'
                ? 'changes'
                : 'rejected',
          itemTitle: p.title ?? (p.itemType === 'system' ? 'Your design system' : 'Your pattern'),
          patternId: p.itemId,
          ...(p.itemType === 'system' ? { itemType: 'system' as const } : {}),
          slug: p.slug ?? undefined,
          reason: p.reason ?? undefined,
        },
      };
    default:
      return null;
  }
}

function render<K extends EmailKind>(
  kind: K,
  data: EmailDataMap[K],
  userId: string,
  unsubscribeKind: string,
  opts: OutboxOptions,
): { email: RenderedEmail; token: string } {
  const token = signUnsubscribe(userId, unsubscribeKind, opts.secret);
  const urls = unsubscribeUrls(opts.origin, token);
  const email = renderEmail(kind, data, { origin: opts.origin, unsubscribeUrl: urls.page });
  return {
    email: {
      ...email,
      headers: { ...email.headers, 'List-Unsubscribe': `<${urls.oneClick}>` },
    },
    token,
  };
}

async function insertOutbox(
  sql: Sql,
  userId: string,
  to: string,
  kind: string,
  r: { email: RenderedEmail; token: string },
  notificationId: string | null,
): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into email_outbox (user_id, to_email, kind, subject, html, text, unsubscribe_token, headers, notification_id)
    values (${userId}, ${to}, ${kind}, ${r.email.subject}, ${r.email.html}, ${r.email.text}, ${r.token},
      ${sql.json(r.email.headers)}, ${notificationId})
    returning id`;
  return row!.id;
}

/** Turn pending notifications into outbox rows. Every notification is marked processed once. */
async function queueNotifications(sql: Sql, opts: OutboxOptions) {
  const out = { queued: 0, skipped: 0 };
  await sql.begin(async (tx) => {
    const t = tx as unknown as Sql;
    const rows = await t<
      (Recipient & { nid: string; kind: string; payload: NotificationPayload })[]
    >`
      select n.id as nid, n.kind, n.payload, p.id, u.email, p.name, p.email_unsubscribed, p.email_opt_in
      from notifications n
      join profiles p on p.id = n.user_id
      left join auth.users u on u.id = p.id
      where n.emailed_at is null
      order by n.created_at
      limit ${opts.limit ?? 500}
      for update of n skip locked`;
    for (const n of rows) {
      const mapped = emailForNotification(n.kind, n.payload);
      if (mapped && n.email && shouldEmail(n.kind, n.email_unsubscribed)) {
        const r = render(mapped.kind, mapped.data as never, n.id, emailGroup(n.kind), opts);
        await insertOutbox(t, n.id, n.email, n.kind, r, n.nid);
        out.queued += 1;
      } else {
        out.skipped += 1;
      }
      await t`update notifications set emailed_at = ${opts.now ?? new Date()} where id = ${n.nid}`;
    }
  });
  return out;
}

/** Record a lifecycle decision once; returns false when it was already decided. */
async function claimLifecycle(
  sql: Sql,
  userId: string,
  kind: LifecycleKind,
  ref: string,
  outcome: 'queued' | 'skipped',
): Promise<boolean> {
  const rows = await sql`
    insert into lifecycle_emails (user_id, kind, ref, outcome) values (${userId}, ${kind}, ${ref}, ${outcome})
    on conflict do nothing returning user_id`;
  return rows.length > 0;
}

async function lifecycle<K extends EmailKind>(
  sql: Sql,
  kind: LifecycleKind,
  ref: string,
  recipients: readonly (Recipient & { data: EmailDataMap[K] })[],
  template: K,
  opts: OutboxOptions,
) {
  const out = { queued: 0, skipped: 0 };
  for (const r of recipients) {
    await sql.begin(async (tx) => {
      const t = tx as unknown as Sql;
      const ok = Boolean(r.email) && lifecycleAllowed(kind, r.email_unsubscribed, r.email_opt_in);
      if (!(await claimLifecycle(t, r.id, kind, ref, ok ? 'queued' : 'skipped'))) return;
      if (!ok) {
        out.skipped += 1;
        return;
      }
      const rendered = render(template, r.data, r.id, kind === 'welcome' ? 'all' : kind, opts);
      const id = await insertOutbox(t, r.id, r.email!, kind, rendered, null);
      await t`update lifecycle_emails set outbox_id = ${id}
        where user_id = ${r.id} and kind = ${kind} and ref = ${ref}`;
      out.queued += 1;
    });
  }
  return out;
}

/** UTC 'YYYY-MM' of the month before `now`, and its display name. */
export function previousMonth(now: Date): { ref: string; label: string } {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return {
    ref: d.toISOString().slice(0, 7),
    label: d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
}

/** The month's blind-vote results, or null when nobody voted. */
export async function benchmarkSummary(
  sql: Sql,
  month: string,
  label: string,
): Promise<BenchmarkData | null> {
  const [row] = await sql<
    { votes: number; wins: number; briefs: number; top_model: string | null }[]
  >`
    with v as (
      select bv.choice, ra.month, ra.brief_slug, ra.model,
        case when ra.with_1press then ra.id else rb.id end as with_id
      from benchmark_votes bv
      join benchmark_runs ra on ra.id = bv.run_a
      join benchmark_runs rb on rb.id = bv.run_b
      where not bv.is_pilot and ra.month = ${month} and ra.with_1press <> rb.with_1press
    ), by_model as (
      select model, avg((choice = with_id)::int) as rate from v group by model
    )
    select count(*)::int as votes, count(*) filter (where choice = with_id)::int as wins,
      (select count(distinct brief_slug) from benchmark_runs where month = ${month})::int as briefs,
      (select model from by_model order by rate desc, model limit 1) as top_model
    from v`;
  if (!row || row.votes === 0) return null;
  return {
    month: label,
    winRate: row.wins / row.votes,
    briefs: row.briefs,
    ...(row.top_model ? { topModel: row.top_model } : {}),
  };
}

export async function queueEmails(sql: Sql, opts: OutboxOptions): Promise<OutboxReport> {
  const now = opts.now ?? new Date();
  const kinds = new Set(opts.lifecycle ?? ['welcome', 'first_pull', 'benchmark']);
  const report: OutboxReport = {
    notifications: await queueNotifications(sql, opts),
    welcome: { queued: 0, skipped: 0 },
    first_pull: { queued: 0, skipped: 0 },
    benchmark: { queued: 0, skipped: 0, month: null },
  };

  if (kinds.has('welcome')) {
    const since = new Date(now.getTime() - (opts.welcomeWindowDays ?? 14) * 86_400_000);
    const rows = await sql<Recipient[]>`
      select p.id, u.email, p.name, p.email_unsubscribed, p.email_opt_in
      from profiles p join auth.users u on u.id = p.id
      where p.created_at >= ${since}
        and not exists (select 1 from lifecycle_emails l where l.user_id = p.id and l.kind = 'welcome')
      order by p.created_at limit ${opts.limit ?? 500}`;
    report.welcome = await lifecycle(
      sql,
      'welcome',
      '',
      rows.map((r) => ({ ...r, data: { name: r.name ?? undefined } })),
      'welcome',
      opts,
    );
  }

  if (kinds.has('first_pull')) {
    const rows = await sql<(Recipient & { item_title: string | null; item_type: string })[]>`
      select p.id, u.email, p.name, p.email_unsubscribed, p.email_opt_in, f.item_type,
        coalesce(
          (select title from patterns where id = f.item_id and f.item_type = 'pattern'),
          (select name from systems where id = f.item_id and f.item_type = 'system'),
          (select coalesce(s.title, a.name) from screens s join apps a on a.id = s.app_id
             where s.id = f.item_id and f.item_type = 'screen')
        ) as item_title
      from profiles p
      join auth.users u on u.id = p.id
      join lateral (
        select item_type, item_id from pulls where user_id = p.id order by created_at, id limit 1
      ) f on true
      where not exists (select 1 from lifecycle_emails l where l.user_id = p.id and l.kind = 'first_pull')
      limit ${opts.limit ?? 500}`;
    report.first_pull = await lifecycle(
      sql,
      'first_pull',
      '',
      rows.map((r) => ({
        ...r,
        data: {
          name: r.name ?? undefined,
          itemTitle: r.item_title ?? (r.item_type === 'system' ? 'a design system' : 'a pattern'),
        },
      })),
      'first_pull',
      opts,
    );
  }

  if (kinds.has('benchmark')) {
    const { ref, label } = previousMonth(now);
    const data = await benchmarkSummary(sql, ref, label);
    if (data) {
      report.benchmark.month = ref;
      const rows = await sql<Recipient[]>`
        select p.id, u.email, p.name, p.email_unsubscribed, p.email_opt_in
        from profiles p join auth.users u on u.id = p.id
        where p.created_at < ${now}
          and not exists (select 1 from lifecycle_emails l
            where l.user_id = p.id and l.kind = 'benchmark' and l.ref = ${ref})
        order by p.created_at limit ${opts.limit ?? 500}`;
      const r = await lifecycle(
        sql,
        'benchmark',
        ref,
        rows.map((x) => ({ ...x, data })),
        'benchmark',
        opts,
      );
      report.benchmark = { ...r, month: ref };
    }
  }
  return report;
}

// Delivery ------------------------------------------------------------------------------------

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

export type Sender = (msg: OutgoingEmail) => Promise<{ id: string }>;

/** Resend's REST API. `from` like "1press <hello@1press.com>". */
export function resendSender(
  apiKey: string,
  from: string,
  fetchImpl: typeof fetch = fetch,
): Sender {
  return async (msg) => {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, ...msg }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) throw new Error(body.message ?? `resend ${res.status}`);
    return { id: body.id };
  };
}

/** The configured sender, or null: rows then stay queued in the local outbox. */
export function senderFromEnv(
  env: Record<string, string | undefined> = process.env,
): Sender | null {
  const key = env.RESEND_API_KEY;
  if (!key) return null;
  return resendSender(key, env.EMAIL_FROM || '1press <hello@1press.com>');
}

export const MAX_SEND_ATTEMPTS = 5;

/** Send queued rows. A row fails for good after MAX_SEND_ATTEMPTS. */
export async function sendQueued(
  sql: Sql,
  send: Sender,
  limit = 100,
): Promise<{ sent: number; failed: number }> {
  const out = { sent: 0, failed: 0 };
  const rows = await sql<
    (OutgoingEmail & { id: string; to_email: string; attempts: number })[]
  >`select id, to_email, subject, html, text, headers, attempts from email_outbox
    where status = 'queued' order by created_at limit ${limit}`;
  for (const r of rows) {
    try {
      const { id } = await send({
        to: r.to_email,
        subject: r.subject,
        html: r.html,
        text: r.text,
        headers: r.headers,
      });
      await sql`update email_outbox set status = 'sent', provider_id = ${id}, sent_at = now(),
        attempts = attempts + 1, error = null where id = ${r.id}`;
      out.sent += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await sql`update email_outbox set attempts = attempts + 1, error = ${msg.slice(0, 500)},
        status = case when attempts + 1 >= ${MAX_SEND_ATTEMPTS} then 'failed' else 'queued' end
        where id = ${r.id}`;
      out.failed += 1;
    }
  }
  return out;
}

/** Apply an unsubscribe from a verified token to profiles.email_unsubscribed. */
export async function unsubscribe(sql: Sql, userId: string, kind: string): Promise<boolean> {
  const rows = await sql`
    update profiles set email_unsubscribed = case
      when ${kind} = 'all' then array['all']::text[]
      when 'all' = any (email_unsubscribed) or ${kind} = any (email_unsubscribed) then email_unsubscribed
      else array_append(email_unsubscribed, ${kind}::text) end
    where id = ${userId} returning id`;
  return rows.length > 0;
}
