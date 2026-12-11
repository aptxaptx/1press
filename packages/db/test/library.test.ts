import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sql } from '../src/index';
import { freshDb } from './helpers';

describe('library_pages', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>;
  let sql: Sql;
  beforeAll(async () => {
    ctx = await freshDb();
    sql = ctx.sql;
  });
  afterAll(async () => ctx.drop());

  it('shows current screens only and prefers light, falling back to dark-only pages', async () => {
    const [app] = await sql<{ id: string }[]>`
      insert into apps (slug, name, url, credit_name, credit_url)
      values ('lp', 'LP', 'https://lp.dev', 'LP', 'https://lp.dev') returning id`;
    const shot = (page: string, theme: string, superseded = false) => sql`
      insert into screens (app_id, image_url, width, height, page_url, theme, viewport, superseded_at)
      values (${app!.id}, '/x.webp', 10, 10, ${page}, ${theme}, 1440, ${superseded ? new Date() : null})`;
    await shot('https://lp.dev/both', 'light');
    await shot('https://lp.dev/both', 'dark');
    await shot('https://lp.dev/dark-only', 'dark');
    await shot('https://lp.dev/old', 'light', true);
    const rows = await sql<{ page_url: string; theme: string; preferred: boolean }[]>`
      select page_url, theme, preferred from library_pages where app_id = ${app!.id} order by page_url, theme`;
    expect(rows).toEqual([
      { page_url: 'https://lp.dev/both', theme: 'dark', preferred: false },
      { page_url: 'https://lp.dev/both', theme: 'light', preferred: true },
      { page_url: 'https://lp.dev/dark-only', theme: 'dark', preferred: true },
    ]);
  });
});
