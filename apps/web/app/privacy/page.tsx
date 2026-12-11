import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/page/Prose';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What 1press collects, why, how long it keeps it, and how to export or delete it.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <Prose
      title="Privacy policy"
      lede="We collect little, keep it briefly and never sell it. Draft pending legal review."
      updated="December 11, 2026"
      sections={[
        {
          id: 'visitors',
          title: 'If you just visit',
          body: (
            <ul>
              <li>No advertising or tracking cookies.</li>
              <li>
                Anonymous product counts (visit, search, press, pull) without cookies. Do Not Track
                and Global Privacy Control turn them off.
              </li>
              <li>
                Rate limits use a hash of your network address that changes every day. We do not
                store the address itself.
              </li>
              <li>Search queries are logged without who made them, to improve results.</li>
            </ul>
          ),
        },
        {
          id: 'members',
          title: 'If you sign in',
          body: (
            <ul>
              <li>Your email address, to sign you in and send the emails you choose.</li>
              <li>
                What you do on purpose: saves, collections, follows, votes, comments, submissions,
                API key names and the pulls you make.
              </li>
              <li>
                API keys are stored only as a hash. We cannot show a key again after you create it.
              </li>
            </ul>
          ),
        },
        {
          id: 'code',
          title: 'Code and pages you check',
          body: (
            <p>
              Code pasted into the taste checker is not stored unless you share the result. Pages
              you press are fetched once in a sandboxed browser; results are cached by address so
              the same press is fast next time.
            </p>
          ),
        },
        {
          id: 'processors',
          title: 'Who helps us run it',
          body: (
            <p>
              Hosting and database (Vercel, Supabase, Fly.io, Cloudflare), email (Resend), error
              reports (Sentry), product counts (PostHog) and AI analysis (Anthropic). They process
              data only to provide their service to us.
            </p>
          ),
        },
        {
          id: 'rights',
          title: 'Export and delete',
          body: (
            <p>
              Download everything we hold about you, or delete your account, from{' '}
              <Link href="/me/privacy">Privacy and your data</Link>. Deletion is immediate; backups
              roll off within 30 days.
            </p>
          ),
        },
        {
          id: 'contact',
          title: 'Contact',
          body: (
            <p>
              <a href={`mailto:${site.email}`}>{site.email}</a>
            </p>
          ),
        },
      ]}
    />
  );
}
