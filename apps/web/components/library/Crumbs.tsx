import Link from 'next/link';
import { site } from '@/lib/site';
import s from './Crumbs.module.css';

export interface Crumb {
  name: string;
  href: string;
}

export function absoluteUrl(path: string): string {
  return new URL(path, site.url).toString();
}

/** Structured data script. "<" is escaped so content can never close the script tag. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

/** Visible breadcrumb plus BreadcrumbList JSON-LD. The last crumb is the current page. */
export function Crumbs({ items }: { items: Crumb[] }) {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: items.map((c, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: c.name,
            item: absoluteUrl(c.href),
          })),
        }}
      />
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <ol>
          {items.map((c, i) => (
            <li key={c.href}>
              {i === items.length - 1 ? (
                <span aria-current="page">{c.name}</span>
              ) : (
                <>
                  <Link href={c.href}>{c.name}</Link>
                  <span aria-hidden="true" className={s.sep}>
                    /
                  </span>
                </>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}
