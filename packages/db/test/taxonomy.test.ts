import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedTaxonomy, TAXONOMY, taxonomyLeaves, type TaxonomyKind } from '../src/taxonomy';
import { freshDb } from './helpers';

describe('taxonomy seed', () => {
  it('meets the section 10 counts', () => {
    expect(taxonomyLeaves('screen_type').length).toBeGreaterThanOrEqual(60);
    expect(taxonomyLeaves('ui_element').length).toBeGreaterThanOrEqual(100);
    expect(taxonomyLeaves('flow_type').length).toBeGreaterThanOrEqual(30);
    expect(taxonomyLeaves('style').length).toBeGreaterThan(0);
    expect(taxonomyLeaves('category').length).toBeGreaterThan(0);
  });

  it('uses lowercase slugs, unique per kind, with real parents', () => {
    const kinds: TaxonomyKind[] = ['screen_type', 'ui_element', 'flow_type', 'style', 'category'];
    for (const kind of kinds) {
      const rows = TAXONOMY.filter((t) => t.kind === kind);
      const slugs = rows.map((r) => r.slug);
      expect(new Set(slugs).size, kind).toBe(slugs.length);
      for (const r of rows) {
        expect(r.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(r.name.trim()).toBe(r.name);
        if (r.parent) expect(slugs, `${kind}/${r.slug} parent`).toContain(r.parent);
      }
    }
  });

  describe('in the database', () => {
    let ctx: Awaited<ReturnType<typeof freshDb>>;
    beforeAll(async () => {
      ctx = await freshDb();
    });
    afterAll(async () => ctx.drop());

    it('seeds idempotently with parent links', async () => {
      const n = await seedTaxonomy(ctx.sql);
      expect(await seedTaxonomy(ctx.sql)).toBe(n);
      const [{ count }] =
        (await ctx.sql`select count(*)::int as count from taxonomy`) as unknown as [
          { count: number },
        ];
      expect(count).toBe(TAXONOMY.length);
      const [row] = await ctx.sql<{ parent: string }[]>`
        select p.slug as parent from taxonomy t join taxonomy p on p.id = t.parent_id
        where t.kind = 'screen_type' and t.slug = 'pricing'`;
      expect(row?.parent).toBe('group-marketing');
    });
  });
});
