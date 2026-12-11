import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Prose } from '@/components/page/Prose';

const CATALOG: Record<
  string,
  { name: string; url: string; kind: string; status: string; blurb: string }
> = {
  '1press': {
    name: '1press Explorer',
    url: 'https://1press.com/library',
    kind: 'own',
    status: 'enabled · full store',
    blurb: 'Screens captured from public apps, tagged and credited.',
  },
  shadcn: {
    name: 'shadcn/ui',
    url: 'https://ui.shadcn.com',
    kind: 'open',
    status: 'enabled · metadata',
    blurb: 'Public registry components, MIT-licensed.',
  },
  mobbin: {
    name: 'Mobbin',
    url: 'https://mobbin.com',
    kind: 'gallery',
    status: 'disabled · awaiting terms review',
    blurb: 'Deep-link only. We do not rehost Mobbin screenshots.',
  },
  refero: {
    name: 'Refero',
    url: 'https://refero.design',
    kind: 'gallery',
    status: 'disabled · awaiting terms review',
    blurb: 'Deep-link only when policy allows.',
  },
  dribbble: {
    name: 'Dribbble',
    url: 'https://dribbble.com',
    kind: 'gallery',
    status: 'disabled · awaiting terms review',
    blurb: 'Deep-link only when policy allows.',
  },
  godly: {
    name: 'Godly',
    url: 'https://godly.website',
    kind: 'gallery',
    status: 'disabled · awaiting terms review',
    blurb: 'Deep-link only when policy allows.',
  },
  primer: {
    name: 'Primer',
    url: 'https://primer.style',
    kind: 'open',
    status: 'enabled · metadata',
    blurb: 'GitHub Primer design system.',
  },
  carbon: {
    name: 'Carbon',
    url: 'https://carbondesignsystem.com',
    kind: 'open',
    status: 'enabled · metadata',
    blurb: 'IBM Carbon design system.',
  },
  govuk: {
    name: 'GOV.UK Design System',
    url: 'https://design-system.service.gov.uk',
    kind: 'open',
    status: 'enabled · metadata',
    blurb: 'GOV.UK components and patterns.',
  },
  chakra: {
    name: 'Chakra UI',
    url: 'https://chakra-ui.com',
    kind: 'open',
    status: 'enabled · metadata',
    blurb: 'Open-source component library.',
  },
  mantine: {
    name: 'Mantine',
    url: 'https://mantine.dev',
    kind: 'open',
    status: 'enabled · metadata',
    blurb: 'Open-source React components.',
  },
};

type Props = { params: Promise<{ provider: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { provider } = await params;
  const row = CATALOG[provider];
  if (!row) return { title: 'Source' };
  return {
    title: row.name,
    description: row.blurb,
    alternates: { canonical: `/sources/${provider}` },
  };
}

export default async function SourceProviderPage({ params }: Props) {
  const { provider } = await params;
  const row = CATALOG[provider];
  if (!row) notFound();

  return (
    <Prose
      title={row.name}
      lede={row.blurb}
      sections={[
        {
          id: 'status',
          title: 'Adapter status',
          body: (
            <ul>
              <li>Kind: {row.kind}</li>
              <li>Status: {row.status}</li>
              <li>
                Site:{' '}
                <a href={row.url} target="_blank" rel="noopener noreferrer">
                  {row.url}
                </a>
              </li>
            </ul>
          ),
        },
        {
          id: 'back',
          title: 'All sources',
          body: (
            <p>
              <Link href="/sources">← Sources index</Link>
            </p>
          ),
        },
      ]}
    />
  );
}
