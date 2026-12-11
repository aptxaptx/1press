import type { Metadata } from 'next';
import { Prose } from '@/components/page/Prose';
import { site } from '@/lib/site';
import { TakedownForm } from './TakedownForm';

export const metadata: Metadata = {
  title: 'Takedown and credit requests',
  description: 'Ask 1press to remove an item or change its credit. We act within 48 hours.',
  alternates: { canonical: '/takedown' },
};

export default function TakedownPage() {
  return (
    <Prose
      title="Takedown and credit requests"
      lede="If something on 1press is yours and you want it removed or credited differently, tell us here. We act within 48 hours."
      sections={[
        {
          id: 'request',
          title: 'Send a request',
          body: <TakedownForm />,
        },
        {
          id: 'what-happens',
          title: 'What happens next',
          body: (
            <ol>
              <li>We reply to confirm we have it, usually the same day.</li>
              <li>
                Within 48 hours we remove the item or fix its credit, or explain why not. Removed
                items leave search, the API and the MCP at the same time.
              </li>
              <li>If you made the app, you can also claim it so future pulls credit you.</li>
            </ol>
          ),
        },
        {
          id: 'dmca',
          title: 'Copyright notices',
          body: (
            <p>
              Formal copyright notices can go to our designated agent at{' '}
              <a href={`mailto:${site.legalEmail}`}>{site.legalEmail}</a>. Include the material, its
              location on 1press, your contact details and a statement of good faith.
            </p>
          ),
        },
      ]}
    />
  );
}
