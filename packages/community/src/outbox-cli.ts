/**
 * Process the email outbox once: queue notification and lifecycle emails, then send through Resend
 * when RESEND_API_KEY is set (otherwise rows stay queued in the local outbox).
 * Run: DATABASE_URL=... pnpm --filter @1press/community outbox
 * Env: SITE_ORIGIN (default http://localhost:3005), ONEPRESS_UNSUBSCRIBE_SECRET, RESEND_API_KEY, EMAIL_FROM.
 */
import { createDb, databaseUrl } from '@1press/db';
import { queueEmails, sendQueued, senderFromEnv } from './outbox';
import { unsubscribeSecret } from './unsubscribe-secret';

const sql = createDb(databaseUrl(), 2);
try {
  const report = await queueEmails(sql, {
    origin: process.env.SITE_ORIGIN || 'http://localhost:3005',
    secret: unsubscribeSecret(),
  });
  console.log(JSON.stringify(report));
  const sender = senderFromEnv();
  if (sender) console.log(JSON.stringify(await sendQueued(sql, sender)));
  else console.log('RESEND_API_KEY not set: emails stay queued in email_outbox (local outbox).');
} finally {
  await sql.end();
}
