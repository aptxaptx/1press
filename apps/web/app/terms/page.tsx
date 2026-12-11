import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/page/Prose';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The terms for using 1press, its library, tools, API and MCP.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <Prose
      title="Terms of use"
      lede="Plain terms for using 1press. Draft pending legal review."
      updated="December 11, 2026"
      sections={[
        {
          id: 'service',
          title: 'The service',
          body: (
            <p>
              1press is a library of real-world interface screens with tools, an API and an MCP
              server. It is free while the community grows. We may change or stop parts of it, and
              we will say so on the <Link href="/status">status page</Link> first where we can.
            </p>
          ),
        },
        {
          id: 'study',
          title: 'Screens are for study',
          body: (
            <>
              <p>
                Screens belong to the companies and people who made them. We show them for study,
                commentary and reference, always credited. You may learn from them and use their
                ideas. Do not copy logos, illustrations, photos or text wholesale into your own
                product.
              </p>
              <p>
                Reprints from Press my app are labeled &ldquo;inspired by&rdquo; and are not
                affiliated with the apps they reference.
              </p>
            </>
          ),
        },
        {
          id: 'your-content',
          title: 'What you publish',
          body: (
            <p>
              You keep the rights to what you submit or publish. You give 1press a license to host,
              show, index and let others pull it with credit to you. Only publish work you made or
              may share. Follow the <Link href="/guidelines">community guidelines</Link>.
            </p>
          ),
        },
        {
          id: 'api',
          title: 'API, MCP and limits',
          body: (
            <p>
              Keep API keys secret and within the published rate limits. Do not scrape the site
              around the API, resell the dataset, or use 1press to fetch sites you have no right to
              fetch. Every response carries credit; keep it when you show results to others.
            </p>
          ),
        },
        {
          id: 'takedown',
          title: 'Takedowns',
          body: (
            <p>
              If something here is yours and you want it changed or removed, use the{' '}
              <Link href="/takedown">takedown form</Link>. We act within 48 hours.
            </p>
          ),
        },
        {
          id: 'liability',
          title: 'No warranty',
          body: (
            <p>
              1press is provided as is. Scores, tags and generated prompts can be wrong; check
              results before you ship them. To the extent the law allows, we are not liable for
              indirect losses from using the service.
            </p>
          ),
        },
        {
          id: 'contact',
          title: 'Contact',
          body: (
            <p>
              Questions about these terms:{' '}
              <a href={`mailto:${site.legalEmail}`}>{site.legalEmail}</a>
            </p>
          ),
        },
      ]}
    />
  );
}
