import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, buttonClass } from '@1press/ui';
import { Container } from '@/components/page/Container';
import { FilterBar } from '@/components/library/FilterBar';
import { Grid } from '@/components/library/Grid';
import { typeLabel } from '@/components/library/ScreenCard';
import {
  activeFilters,
  isIndexable,
  libraryCanonical,
  parseQuery,
  toSearch,
  withChange,
  type FilterKey,
  type LibraryQuery,
} from '@/lib/library/params';
import { libraryFacets, searchLibrary, type Facets } from '@/lib/library/queries';
import s from './page.module.css';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = parseQuery(await searchParams);
  const indexable = isIndexable(query);
  return {
    title: query.q ? `“${query.q}” in the library` : 'Library',
    description:
      'Real screens from great apps, tagged by screen type, element, flow and style. Search, filter and pull any of them into your AI.',
    alternates: { canonical: libraryCanonical(query) },
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

function facetName(facets: Facets, key: FilterKey, value: string): string {
  if (key === 'color') return value;
  if (key === 'theme') return value === 'dark' ? 'Dark' : 'Light';
  const list = facets[key as keyof Facets] as { slug: string; name: string }[] | undefined;
  return list?.find((f) => f.slug === value)?.name ?? value;
}

function heading(query: LibraryQuery, facets: Facets): string {
  if (query.q) return `Results for “${query.q}”`;
  if (query.type) return `${typeLabel(query.type)} screens`;
  if (query.app) return `${facetName(facets, 'app', query.app)} screens`;
  return 'Library';
}

export default async function LibraryPage({ searchParams }: Props) {
  const query = parseQuery(await searchParams);
  const [page, facets] = await Promise.all([searchLibrary(query), libraryFacets()]);
  const filters = activeFilters(query);
  const href = (change: Partial<LibraryQuery>) => `/library${toSearch(withChange(query, change))}`;

  return (
    <Container wide>
      <header className={s.head}>
        <h1 className={s.title}>{heading(query, facets)}</h1>
        <p className={s.count} aria-live="polite">
          Showing {page.total.toLocaleString('en-US')} {page.total === 1 ? 'screen' : 'screens'}
          {filters.length > 0 && (
            <>
              {' · '}
              <Link href={href({ ...Object.fromEntries(filters.map((f) => [f.key, null])) })}>
                Clear filters
              </Link>
            </>
          )}
        </p>
      </header>

      <FilterBar query={query} facets={facets} />

      {filters.length > 0 && (
        <ul className={s.chips} aria-label="Active filters">
          {filters.map((f) => (
            <li key={f.key}>
              <Link href={href({ [f.key]: null })} className={s.chip}>
                {f.key === 'color' && (
                  <span className={s.swatch} style={{ background: f.value }} aria-hidden="true" />
                )}
                {facetName(facets, f.key, f.value)}
                <span className="visually-hidden">, remove filter</span>
                <span aria-hidden="true">×</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {page.items.length === 0 ? (
        <div className={s.empty}>
          <EmptyState size={160} />
          <h2>Nothing matches yet</h2>
          <p>
            Try fewer filters or other words. Searches with no results go to the Explorer, which
            captures what people look for.
          </p>
          <Link href="/library" className={buttonClass('secondary')}>
            See every screen
          </Link>
        </div>
      ) : (
        <Grid items={page.items} groupByApp={query.group === 'app'} />
      )}

      {(query.page > 1 || page.hasMore) && (
        <nav className={s.pager} aria-label="Pages">
          {query.page > 1 && (
            <Link href={href({ page: query.page - 1 })} className={buttonClass('secondary')}>
              Previous
            </Link>
          )}
          {page.hasMore && (
            <Link href={href({ page: query.page + 1 })} className={buttonClass('secondary')}>
              Next page
            </Link>
          )}
        </nav>
      )}
    </Container>
  );
}
