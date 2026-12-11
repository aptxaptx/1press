import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/page/Prose';

export const metadata: Metadata = {
  title: 'Sources',
  description:
    'Every UI provider 1press can route to: our Explorer, open design systems, and galleries we deep-link under policy.',
  alternates: { canonical: '/sources' },
};

const OWN = [{ slug: '1press', name: '1press Explorer', access: 'internal', store: 'full' }];
const OPEN = [
  { slug: 'shadcn', name: 'shadcn/ui', access: 'api', store: 'metadata' },
  { slug: 'primer', name: 'Primer', access: 'sitemap', store: 'metadata' },
  { slug: 'carbon', name: 'Carbon', access: 'sitemap', store: 'metadata' },
  { slug: 'govuk', name: 'GOV.UK Design System', access: 'sitemap', store: 'metadata' },
  { slug: 'chakra', name: 'Chakra UI', access: 'sitemap', store: 'metadata' },
  { slug: 'mantine', name: 'Mantine', access: 'sitemap', store: 'metadata' },
];
const GALLERY = [
  { slug: 'mobbin', name: 'Mobbin', note: 'Deep-link only · disabled until terms review' },
  { slug: 'refero', name: 'Refero', note: 'Deep-link only · disabled until terms review' },
  { slug: 'dribbble', name: 'Dribbble', note: 'Deep-link only · disabled until terms review' },
  { slug: 'godly', name: 'Godly', note: 'Deep-link only · disabled until terms review' },
];

export default function SourcesPage() {
  return (
    <Prose
      title="Sources"
      lede="1press is an OpenRouter for design: one search across providers, ranked and credited. We never rehost closed gallery images."
      updated="2026-12-11"
      sections={[
        {
          id: 'own',
          title: 'Our captures',
          body: (
            <ul>
              {OWN.map((p) => (
                <li key={p.slug}>
                  <Link href={`/sources/${p.slug}`}>{p.name}</Link> — {p.access}, store {p.store}
                </li>
              ))}
            </ul>
          ),
        },
        {
          id: 'open',
          title: 'Open design systems',
          body: (
            <ul>
              {OPEN.map((p) => (
                <li key={p.slug}>
                  <Link href={`/sources/${p.slug}`}>{p.name}</Link> — {p.access}, store {p.store}
                </li>
              ))}
            </ul>
          ),
        },
        {
          id: 'galleries',
          title: 'Galleries (policy-gated)',
          body: (
            <>
              <p>
                Indexed only when robots and terms allow. Results deep-link out; we store metadata
                at most.
              </p>
              <ul>
                {GALLERY.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/sources/${p.slug}`}>{p.name}</Link> — {p.note}
                  </li>
                ))}
              </ul>
            </>
          ),
        },
      ]}
    />
  );
}
