import type { Metadata } from 'next';
import Link from 'next/link';
import {
  EMAIL_PREFERENCES,
  notificationLink,
  notificationText,
  type NotificationPayload,
} from '@1press/community';
import { Empty } from '@/components/community/Empty';
import k from '@/components/community/kit.module.css';
import { markNotificationsRead } from '@/lib/community/actions/notifications';
import { asViewer } from '@/lib/community/db';
import { requireUser } from '@/lib/community/session';
import { EmailPreferences } from './EmailPreferences';
import s from './notifications.module.css';

export const metadata: Metadata = { title: 'Notifications', robots: { index: false } };

interface Row {
  id: string;
  kind: string;
  payload: NotificationPayload;
  read_at: Date | null;
  created_at: Date;
}

function when(d: Date): string {
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default async function NotificationsPage() {
  const user = await requireUser('/me/notifications');
  const [rows, prefs] = await asViewer(user, (sql) =>
    Promise.all([
      sql<Row[]>`select id, kind, payload, read_at, created_at from notifications
        where user_id = ${user.id} order by created_at desc limit 100`,
      sql<
        { email_unsubscribed: string[] }[]
      >`select email_unsubscribed from profiles where id = ${user.id}`,
    ]),
  );
  const unread = rows.filter((r) => !r.read_at).length;
  const unsubscribed = prefs[0]?.email_unsubscribed ?? [];

  return (
    <div className={`${k.page} ${k.narrow}`}>
      <div className={s.top}>
        <header className={k.stack}>
          <h1 className={k.title}>Notifications</h1>
          <p className={k.muted} aria-live="polite">
            {unread ? `${unread} unread` : 'All caught up'}
          </p>
        </header>
        {unread ? (
          <form action={markNotificationsRead}>
            <input type="hidden" name="id" value="all" />
            <button className={k.buttonSecondary} type="submit">
              Mark all read
            </button>
          </form>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <Empty title="No notifications yet">
          <p>Follows, comments, reviews and pull milestones show up here.</p>
        </Empty>
      ) : (
        <ul className={s.list}>
          {rows.map((n) => (
            <li key={n.id} className={s.item} data-unread={n.read_at ? undefined : 'true'}>
              <span className={s.dot} aria-hidden="true" />
              <div className={s.body}>
                <Link className={s.text} href={notificationLink(n.kind, n.payload)}>
                  {!n.read_at ? <span className={k.visuallyHidden}>Unread: </span> : null}
                  {notificationText(n.kind, n.payload)}
                </Link>
                {n.payload.reason ? (
                  <p className={`${k.small} ${k.muted}`}>{n.payload.reason}</p>
                ) : null}
                <span className={`${k.small} ${k.muted}`}>{when(n.created_at)}</span>
              </div>
              {!n.read_at ? (
                <form action={markNotificationsRead}>
                  <input type="hidden" name="id" value={n.id} />
                  <button
                    className={k.buttonGhost}
                    type="submit"
                    aria-label={`Mark read: ${notificationText(n.kind, n.payload)}`}
                  >
                    Mark read
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <section className={k.section} aria-labelledby="email-h">
        <h2 id="email-h" className={k.h2}>
          Email
        </h2>
        <p className={k.muted} style={{ marginBottom: 'var(--space-6)' }}>
          {user.email ? `Sent to ${user.email}. ` : ''}New followers stay in the app. Every email
          has one link and an unsubscribe link.
        </p>
        <EmailPreferences prefs={EMAIL_PREFERENCES} unsubscribed={unsubscribed} />
      </section>
    </div>
  );
}
