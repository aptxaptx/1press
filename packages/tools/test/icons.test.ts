import { describe, expect, it } from 'vitest';
import {
  ICON_SETS,
  iconsPrompt,
  loadIconSet,
  renderIconSvg,
  searchIcons,
  type IconEntry,
  type IconSetId,
} from '../src/icons';
import { isValidSvg } from '../src/logo';

const SETS: IconSetId[] = ['lucide', 'phosphor', 'heroicons'];

describe('icon data', () => {
  it.each(SETS)('%s loads with more than 200 well-formed icons', async (set) => {
    const icons = await loadIconSet(set);
    expect(icons.length).toBeGreaterThan(200);
    for (const e of icons.slice(0, 50)) {
      expect(e.n).toMatch(/^[a-z0-9-]+$/);
      expect(Array.isArray(e.t)).toBe(true);
      expect(e.s.startsWith('<')).toBe(true);
      expect(e.s).not.toContain('<svg');
      expect(e.v).toMatch(/^0 0 \d+ \d+$/);
    }
  });
});

describe('searchIcons', () => {
  const entries: IconEntry[] = [
    { n: 'user-plus', t: ['add', 'person'], s: '<path d="M0 0"/>', v: '0 0 24 24' },
    { n: 'users', t: ['group', 'people'], s: '<path d="M0 0"/>', v: '0 0 24 24' },
    { n: 'circle-user', t: ['profile'], s: '<path d="M0 0"/>', v: '0 0 24 24' },
    { n: 'contact', t: ['user', 'person'], s: '<path d="M0 0"/>', v: '0 0 24 24' },
    { n: 'user', t: ['person', 'account'], s: '<path d="M0 0"/>', v: '0 0 24 24' },
  ];
  it('ranks exact name, then prefix, then contains, then tag', () => {
    expect(searchIcons(entries, 'user').map((e) => e.n)).toEqual([
      'user',
      'users',
      'user-plus',
      'circle-user',
      'contact',
    ]);
  });
  it('matches multi-word queries on names and tags', () => {
    expect(searchIcons(entries, 'user add').map((e) => e.n)).toEqual(['user-plus']);
    expect(searchIcons(entries, 'people')[0]?.n).toBe('users');
    expect(searchIcons(entries, 'zzz')).toEqual([]);
    expect(searchIcons(entries, '  ', 2)).toHaveLength(2);
  });
  it('finds real icons by exact name first', async () => {
    const lucide = await loadIconSet('lucide');
    expect(searchIcons(lucide, 'search')[0]?.n).toBe('search');
    const phosphor = await loadIconSet('phosphor');
    expect(searchIcons(phosphor, 'house')[0]?.n).toBe('house');
  });
});

describe('renderIconSvg', () => {
  it.each(SETS)('%s renders valid SVG, with stroke-width only for stroke sets', async (set) => {
    const icons = await loadIconSet(set);
    for (const e of icons.slice(0, 40)) {
      const svg = renderIconSvg(e, set, { size: 20, stroke: 1.5 });
      expect(isValidSvg(svg)).toBe(true);
      expect(svg).toContain('width="20"');
      if (ICON_SETS[set].strokeBased) expect(svg).toContain('stroke-width="1.5"');
      else expect(svg).not.toContain('stroke-width');
    }
  });
  it('rejects unsafe colors', () => {
    const e: IconEntry = { n: 'x', t: [], s: '<path d="M0 0"/>', v: '0 0 24 24' };
    expect(renderIconSvg(e, 'lucide', { color: '"><script>' })).toContain('stroke="currentColor"');
    expect(renderIconSvg(e, 'lucide', { color: '#5b45e0' })).toContain('stroke="#5b45e0"');
  });
});

describe('iconsPrompt', () => {
  it('names the package, size, stroke and components', () => {
    const p = iconsPrompt({
      set: 'lucide',
      size: 20,
      stroke: 1.5,
      icons: ['house', 'arrow-right'],
    });
    expect(p).toContain('lucide-react');
    expect(p).toContain('strokeWidth={1.5}');
    expect(p).toContain('ArrowRight');
    expect(iconsPrompt({ set: 'phosphor', size: 24, stroke: 0, icons: ['house'] })).toContain(
      'HouseIcon',
    );
    expect(iconsPrompt({ set: 'heroicons', size: 24, stroke: 1.5, icons: ['home'] })).toContain(
      '@heroicons/react/24/outline',
    );
  });
});
