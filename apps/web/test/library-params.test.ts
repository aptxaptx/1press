import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  EMPTY_QUERY,
  isIndexable,
  libraryCanonical,
  normalizeHex,
  parseQuery,
  toSearch,
  withChange,
} from '../lib/library/params';

describe('library URL state', () => {
  it('parses valid params and drops junk', () => {
    const q = parseQuery({
      q: '  dark pricing ',
      type: 'Pricing',
      element: 'date picker',
      platform: 'ios',
      color: '5B45E0',
      sort: 'pulled',
      group: 'app',
      page: '3',
      theme: 'purple',
    });
    expect(q).toMatchObject({
      q: 'dark pricing',
      type: 'pricing',
      element: null,
      platform: 'ios',
      color: '#5b45e0',
      sort: 'pulled',
      group: 'app',
      page: 3,
      theme: null,
    });
  });

  it('defaults sort to relevance with a query and trending without', () => {
    expect(parseQuery({ q: 'x' }).sort).toBe('relevance');
    expect(parseQuery({}).sort).toBe('trending');
    expect(parseQuery(new URLSearchParams('page=-4')).page).toBe(1);
  });

  it('round-trips through a minimal, stable query string', () => {
    const q = parseQuery({ q: 'onboarding', type: 'sign-up', color: '#abc', sort: 'new' });
    const s = toSearch(q);
    expect(s).toBe('?q=onboarding&type=sign-up&color=aabbcc&sort=new');
    expect(parseQuery(new URLSearchParams(s.slice(1)))).toEqual(q);
    expect(toSearch(EMPTY_QUERY)).toBe('');
  });

  it('resets paging on change and lists active filters', () => {
    const q = withChange({ ...EMPTY_QUERY, page: 4 }, { style: 'dark' });
    expect(q.page).toBe(1);
    expect(activeFilters(q)).toEqual([{ key: 'style', value: 'dark' }]);
  });

  it('indexes only the plain first page', () => {
    expect(isIndexable(EMPTY_QUERY)).toBe(true);
    expect(isIndexable({ ...EMPTY_QUERY, q: 'x' })).toBe(false);
    expect(isIndexable({ ...EMPTY_QUERY, page: 2 })).toBe(false);
  });

  it('normalizes hex colors', () => {
    expect(normalizeHex('#FFF')).toBe('#ffffff');
    expect(normalizeHex('12345g')).toBeNull();
  });
});

describe('libraryCanonical', () => {
  const q = (o: Partial<typeof EMPTY_QUERY>) => ({ ...EMPTY_QUERY, ...o });
  it('sends single-facet views to their hub, ignoring sort, theme and page', () => {
    expect(libraryCanonical(q({ type: 'pricing', sort: 'new', page: 3 }))).toBe(
      '/examples/pricing',
    );
    expect(libraryCanonical(q({ type: 'pricing', theme: 'dark' }))).toBe('/examples/pricing');
    expect(libraryCanonical(q({ type: 'pricing', category: 'fintech' }))).toBe(
      '/examples/pricing/fintech',
    );
    expect(libraryCanonical(q({ element: 'toggle' }))).toBe('/ui-elements/toggle');
    expect(libraryCanonical(q({ flow: 'onboarding' }))).toBe('/flows/type/onboarding');
  });
  it('keeps everything else on /library', () => {
    expect(libraryCanonical(q({}))).toBe('/library');
    expect(libraryCanonical(q({ q: 'pricing', type: 'pricing' }))).toBe('/library');
    expect(libraryCanonical(q({ type: 'pricing', element: 'toggle' }))).toBe('/library');
    expect(libraryCanonical(q({ category: 'fintech' }))).toBe('/library');
  });
});
