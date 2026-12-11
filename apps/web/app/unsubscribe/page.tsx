import type { Metadata } from 'next';
import { EMAIL_PREFERENCES, verifyUnsubscribe } from '@1press/community';
import { unsubscribeSecret } from '@1press/community/unsubscribe-secret';
import k from '@/components/community/kit.module.css';
import { UnsubscribeForm } from './UnsubscribeForm';

export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ token?: string }> };

/** What an unsubscribe kind turns off, in words. */
function describe(kind: string): string {
  if (kind === 'all') return 'all email from 1press';
  const pref = EMAIL_PREFERENCES.find((p) => p.kind === kind);
  return pref ? `${pref.label.toLowerCase()} emails` : 'these emails';
}

/**
 * The email's unsubscribe link lands here. Nothing changes on GET, so link scanners cannot
 * unsubscribe anyone; one press confirms. Mail clients use POST /unsubscribe/one-click.
 */
export default async function UnsubscribePage({ searchParams }: Props) {
  const { token = '' } = await searchParams;
  const claim = verifyUnsubscribe(token, unsubscribeSecret());
  return (
    <div className={`${k.page} ${k.narrow}`}>
      <header className={k.header}>
        <h1 className={k.title}>Unsubscribe</h1>
        {claim ? (
          <p className={k.lede}>
            Stop {describe(claim.kind)}? You can turn them back on in your notification settings.
          </p>
        ) : (
          <p className={k.lede}>
            This link is not valid. Sign in and manage email from your{' '}
            <a href="/me/notifications">notification settings</a>.
          </p>
        )}
      </header>
      {claim ? <UnsubscribeForm token={token} what={describe(claim.kind)} /> : null}
    </div>
  );
}
