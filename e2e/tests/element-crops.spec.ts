import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

/** P4-05 crops on the /ui-elements hubs: one close-up per app, each opening its screen. */
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54322/onepress';
const psql = (sql: string) => execFileSync('psql', [DB, '-Atc', sql]).toString().trim();

const ids: string[] = [];
test.afterAll(() => {
  if (ids.length) psql(`delete from element_crops where id in ('${ids.join("','")}')`);
});

test('element hub shows close-ups that link to their screens', async ({ page }) => {
  // Two screens from different apps that carry a navbar.
  const screens = psql(
    `select distinct on (s.app_id) s.id || '|' || s.image_url from screens s
     where s.status = 'published' and s.superseded_at is null order by s.app_id, s.captured_at desc limit 2`,
  ).split('\n');
  for (const row of screens) {
    const [id, url] = row.split('|');
    ids.push(
      psql(
        `insert into element_crops (screen_id, element_type, bbox, image_url)
         values ('${id}', 'navbar', '{"x":0,"y":0,"w":1440,"h":88}', '${url}') returning id`,
      ).split('\n')[0]!,
    );
  }
  await page.goto('/ui-elements/navbar');
  const section = page.getByRole('region', { name: 'Close-ups' });
  await expect(section).toBeVisible();
  const links = section.getByRole('link');
  await expect(links).toHaveCount(2);
  const href = await links.first().getAttribute('href');
  expect(href).toMatch(/^\/screens\/[0-9a-f-]{36}$/);
  await links.first().click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});
