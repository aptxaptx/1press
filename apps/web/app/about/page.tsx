import type { Metadata } from 'next';
import Link from 'next/link';
import { PressMascot } from '@1press/ui';
import { Prose } from '@/components/page/Prose';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'About',
  description:
    '1press is a free library of great real-world UI that anyone building with AI can search, learn from and pull into their product.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <Prose
      title="About 1press"
      lede="A free library of great real-world UI that anyone building with AI can search, learn from and pull into their product in one press."
      sections={[
        {
          id: 'why',
          title: 'Why it exists',
          body: (
            <>
              <p>
                AI now builds most new software. Left alone, it builds the same generic screen again
                and again. 1press keeps human taste at the center: real screens from apps people
                love, explained, credited and ready for your AI to use.
              </p>
              <p>
                The name is the printing press, which put craft in everyone&apos;s hands. One press
                from taste to product.
              </p>
            </>
          ),
        },
        {
          id: 'how',
          title: 'How it works',
          body: (
            <ul>
              <li>
                The Explorer captures public apps and tags every screen. Curators check them against
                the <Link href="/standard">taste standard</Link>.
              </li>
              <li>
                You search the <Link href="/library">library</Link>, copy a prompt, or connect the{' '}
                <Link href="/docs/mcp">MCP</Link> so Claude, ChatGPT or Cursor search it for you.
              </li>
              <li>Every pull credits the app or creator behind the work.</li>
            </ul>
          ),
        },
        {
          id: 'credit',
          title: 'Credit and takedowns',
          body: (
            <p>
              Screens are shown for study and credited to their makers. Reprints are labeled
              &ldquo;inspired by&rdquo; and never reproduce logos. If you made something here and
              want it credited differently or removed, use the{' '}
              <Link href="/takedown">takedown form</Link>; we answer within 48 hours.
            </p>
          ),
        },
        {
          id: 'contact',
          title: 'Contact',
          body: (
            <>
              <p>
                Support and general questions: <a href={`mailto:${site.email}`}>{site.email}</a>
                <br />
                Legal and takedowns: <a href={`mailto:${site.legalEmail}`}>{site.legalEmail}</a>
              </p>
              <p>
                Logo: <a href="/logo.svg">SVG</a>. Write it &ldquo;1press&rdquo; in lowercase; say
                &ldquo;one press&rdquo;.
              </p>
              <PressMascot size={96} title="The 1press printing press" />
            </>
          ),
        },
      ]}
    />
  );
}
