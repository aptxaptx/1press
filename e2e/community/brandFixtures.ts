import { sql } from './helpers';

/**
 * Two public published systems so a fresh database has at least 5 taste picks (the seed has 4
 * patterns). Owned by the seed creator mira; removed by cleanupBrandFixtures.
 */
export async function seedBrandFixtures() {
  await cleanupBrandFixtures();
  const [mira] = await sql<{ id: string }[]>`select id from profiles where handle = 'mira'`;
  const fixtures = [
    { slug: 'e2e-brand-forest', name: 'E2E Forest', accent: '#2f6f5e' },
    { slug: 'e2e-brand-ember', name: 'E2E Ember', accent: '#b4532a' },
  ];
  for (const f of fixtures) {
    const [s] = await sql<{ id: string }[]>`
      insert into systems (slug, name, owner_id, creator_id, source, visibility, status)
      values (${f.slug}, ${f.name}, ${mira!.id}, ${mira!.id}, 'creator', 'public', 'published')
      returning id`;
    const tokens = { color: { light: { accent: f.accent, ink: '#1c1b1f', canvas: '#fafaf7' } } };
    const [v] = await sql<{ id: string }[]>`
      insert into system_versions (system_id, version, tokens, prompt)
      values (${s!.id}, 1, ${sql.json(tokens)}, 'Fixture system for brand builder e2e.')
      returning id`;
    await sql`update systems set current_version_id = ${v!.id} where id = ${s!.id}`;
  }
}

export async function cleanupBrandFixtures() {
  await sql`delete from systems where slug like 'e2e-brand-%'`;
}

/** Brands and their systems for e2e members go when cleanupMembers deletes the users. */
export async function cleanupBrandSystems() {
  await sql`delete from systems where source = 'brand' and owner_id in (
    select id from auth.users where email like '%@e2e.1press.dev')`;
}
