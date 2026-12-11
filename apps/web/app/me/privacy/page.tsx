import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import { requireUser } from '@/lib/community/session';
import { AnalyticsChoice, DeleteAccount } from './PrivacyControls';
import s from './privacy.module.css';

export const metadata: Metadata = { title: 'Privacy and your data', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function PrivacyPage() {
  const user = await requireUser('/me/privacy');
  return (
    <div className={`${k.page} ${k.narrow}`}>
      <header className={k.header}>
        <h1 className={k.title}>Privacy and your data</h1>
        <p className={k.lede}>
          What we keep is listed in the <Link href="/privacy">privacy policy</Link>. Here you can
          take all of it with you, or delete it.
        </p>
      </header>
      <div className={s.sections}>
        <section aria-labelledby="export" className={k.card}>
          <h2 id="export" className={k.h2}>
            Export your data
          </h2>
          <p>
            One JSON file with your profile, saves, votes, follows, collections, comments, reports,
            submissions, published work, presses, checks, pulls you made, notifications and API key
            names. Secrets are never included.
          </p>
          <span>
            <a className={k.button} href="/me/privacy/export" download>
              Download my data
            </a>
          </span>
        </section>

        <section aria-labelledby="analytics" className={k.card}>
          <h2 id="analytics" className={k.h2}>
            Product analytics
          </h2>
          <p>
            1press counts a few anonymous steps (visit, search, press, pattern view, pull, sign-up)
            to see what helps. No cookies, no profile, no text you type. Do Not Track and Global
            Privacy Control turn it off automatically.
          </p>
          <AnalyticsChoice />
        </section>

        <section aria-labelledby="delete" className={`${k.card} ${s.danger}`}>
          <h2 id="delete" className={k.h2}>
            Delete my account
          </h2>
          <p>
            This removes your account, profile, saves, votes, follows, collections, comments and
            settings right away. It cannot be undone. Published patterns and systems stay in the
            library without your name, and pull counts stay in totals.
          </p>
          <DeleteAccount handle={user.handle} />
        </section>
      </div>
    </div>
  );
}
