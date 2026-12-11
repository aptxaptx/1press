import Link from 'next/link';
import type { ReactNode } from 'react';
import { Crumbs, JsonLd, type Crumb } from '@/components/library/Crumbs';
import { site } from '@/lib/site';
import { Grid } from '@/components/library/Grid';
import type { ScreenCard } from '@/lib/library/queries';
import type { HubLink } from '@/lib/seo/hubs';
import s from './HubPage.module.css';

/** Shared layout for SEO hubs: breadcrumbs, title, curator intro slot, grid, cross-links. */
export function HubPage({
  crumbs,
  title,
  lede,
  intro,
  items,
  libraryHref,
  total,
  groups,
  children,
  listUrls,
}: {
  crumbs: Crumb[];
  title: string;
  lede: ReactNode;
  intro?: ReactNode;
  items?: ScreenCard[];
  libraryHref?: string;
  total?: number;
  groups: { title: string; links: HubLink[] }[];
  children?: ReactNode;
  /** Paths of the listed items when they are not screens (flow hub). */
  listUrls?: string[];
}) {
  const urls = (listUrls ?? items?.map((c) => `/screens/${c.id}`) ?? []).map(
    (p) => `${site.url}${p}`,
  );
  return (
    <div className={s.page}>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          url: `${site.url}${crumbs.at(-1)?.href ?? ''}`,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: urls.length,
            itemListElement: urls.map((url, i) => ({ '@type': 'ListItem', position: i + 1, url })),
          },
        }}
      />
      <div className={s.head}>
        <Crumbs items={crumbs} />
        <h1 className={s.title}>{title}</h1>
        <p className={s.lede}>{lede}</p>
      </div>
      {intro}
      {items && items.length ? (
        <section aria-label="Examples" className={s.grid}>
          <Grid items={items} />
          {libraryHref && total && total > items.length ? (
            <p className={s.more}>
              <Link href={libraryHref}>See all {total} in the library</Link>
            </p>
          ) : null}
        </section>
      ) : null}
      {children}
      {groups
        .filter((g) => g.links.length)
        .map((g) => (
          <nav key={g.title} aria-label={g.title} className={s.group}>
            <h2 className={s.h2}>{g.title}</h2>
            <ul className={s.chips}>
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={s.chip}>
                    {l.name} <span className={s.count}>{l.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
    </div>
  );
}
