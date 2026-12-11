import type { Metadata } from 'next';
import { ButtonLink } from '@1press/ui';
import { getViewer } from '@/lib/press/viewer';
import { oauthSecret, readRequest } from '../_lib';
import s from './page.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Connect an app to 1press',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ request?: string }> };

export default async function ConsentPage({ searchParams }: Props) {
  const { request = '' } = await searchParams;
  const secret = oauthSecret();
  const req = secret ? readRequest(secret, request) : null;

  if (!req) {
    return (
      <main className={s.page}>
        <h1 className={s.title}>This connection link has expired</h1>
        <p className={s.lead}>Go back to your AI tool and connect 1press again.</p>
      </main>
    );
  }

  const viewer = await getViewer();
  if (!viewer.userId) {
    const next = `/oauth/consent?request=${encodeURIComponent(request)}`;
    return (
      <main className={s.page}>
        <h1 className={s.title}>Sign in to connect {req.clientName}</h1>
        <p className={s.lead}>
          {req.clientName} wants to use 1press with your account. Sign in first, then you can allow
          it.
        </p>
        <div className={s.actions}>
          <ButtonLink href={`/signin?next=${encodeURIComponent(next)}`} variant="primary">
            Sign in
          </ButtonLink>
        </div>
      </main>
    );
  }

  return (
    <main className={s.page}>
      <h1 className={s.title}>Allow {req.clientName} to use 1press?</h1>
      <p className={s.lead}>
        It will be able to search the library, read patterns and design systems, and read your
        active workspace system, as you. It cannot change anything in your account.
      </p>
      <ul className={s.facts}>
        <li>
          <span className={s.label}>Returns to</span>
          <span className={s.value}>{req.redirectHost}</span>
        </li>
        <li>
          <span className={s.label}>Access</span>
          <span className={s.value}>Read only</span>
        </li>
      </ul>
      <form method="post" action="/oauth/consent/decide" className={s.actions}>
        <input type="hidden" name="request" value={request} />
        <button type="submit" name="decision" value="allow" className={s.allow}>
          Allow
        </button>
        <button type="submit" name="decision" value="deny" className={s.deny}>
          Cancel
        </button>
      </form>
      <p className={s.note}>You can disconnect any app later in your account settings.</p>
    </main>
  );
}
