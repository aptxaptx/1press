/**
 * Community lane seed: creators, a curator, members, fixture patterns credited to creators, follows,
 * pulls, a weekly issue and a public collection. Idempotent. Uses existing library screens when main's
 * seed has run; otherwise adds a small fixture app (labelled source 'fixture').
 * Run: DATABASE_URL=... pnpm --filter @1press/community seed
 */
import { createDb, databaseUrl, type Sql } from '@1press/db';
import { hashInviteCode } from './invites';
import { seedSystems } from './seed-systems';

export const SEED_PEOPLE = [
  {
    handle: 'dennis',
    name: 'Dennis',
    role: 'curator',
    bio: 'Curator at 1press. Looking for screens that do one thing well.',
    specialties: ['Product design', 'Curation'],
  },
  {
    handle: 'mira',
    name: 'Mira Okafor',
    role: 'creator',
    bio: 'Product designer. Dense dashboards that still breathe.',
    specialties: ['Dashboards', 'Data tables', 'Fintech'],
    location: 'Lagos',
  },
  {
    handle: 'tomas',
    name: 'Tomás Reyes',
    role: 'creator',
    bio: 'Design engineer shipping with AI. Type first, color last.',
    specialties: ['Typography', 'Design systems'],
    location: 'Mexico City',
  },
  {
    handle: 'ana',
    name: 'Ana Lindqvist',
    role: 'creator',
    bio: 'Onboarding and empty states. Calm, short, useful.',
    specialties: ['Onboarding', 'Mobile'],
    location: 'Stockholm',
  },
  { handle: 'sam', name: 'Sam Patel', role: 'member', bio: null, specialties: [] },
  { handle: 'lee', name: 'Lee Park', role: 'member', bio: null, specialties: [] },
] as const;

/** A small abstract UI mock as an SVG data URL, so fixtures render without storage. */
export function fixtureScreen(
  kind: 'pricing' | 'dashboard' | 'onboarding' | 'settings',
  accent = '#5b45e0',
): string {
  const bars: Record<typeof kind, string> = {
    pricing: `<rect x="60" y="150" width="200" height="300" rx="16" fill="#fff" stroke="#e3e1f0"/><rect x="300" y="130" width="200" height="340" rx="16" fill="#fff" stroke="${accent}" stroke-width="2"/><rect x="540" y="150" width="200" height="300" rx="16" fill="#fff" stroke="#e3e1f0"/><rect x="330" y="400" width="140" height="40" rx="20" fill="${accent}"/><rect x="90" y="190" width="80" height="14" rx="7" fill="#1c1b3a"/><rect x="330" y="170" width="80" height="14" rx="7" fill="#1c1b3a"/><rect x="570" y="190" width="80" height="14" rx="7" fill="#1c1b3a"/><rect x="320" y="70" width="160" height="28" rx="14" fill="#ebe7ff"/>`,
    dashboard: `<rect x="0" y="0" width="160" height="500" fill="#1c1b3a"/><rect x="200" y="40" width="250" height="120" rx="12" fill="#fff" stroke="#e3e1f0"/><rect x="480" y="40" width="280" height="120" rx="12" fill="#fff" stroke="#e3e1f0"/><path d="M220 130 L280 100 L340 115 L420 70" stroke="${accent}" stroke-width="3" fill="none"/><rect x="200" y="190" width="560" height="270" rx="12" fill="#fff" stroke="#e3e1f0"/><rect x="220" y="220" width="520" height="10" rx="5" fill="#e3e1f0"/><rect x="220" y="260" width="520" height="10" rx="5" fill="#e3e1f0"/><rect x="220" y="300" width="520" height="10" rx="5" fill="#e3e1f0"/>`,
    onboarding: `<rect x="250" y="60" width="300" height="380" rx="20" fill="#fff" stroke="#e3e1f0"/><circle cx="400" cy="170" r="50" fill="#ebe7ff"/><rect x="310" y="250" width="180" height="16" rx="8" fill="#1c1b3a"/><rect x="290" y="285" width="220" height="10" rx="5" fill="#e3e1f0"/><rect x="300" y="370" width="200" height="40" rx="20" fill="${accent}"/><rect x="360" y="330" width="80" height="6" rx="3" fill="${accent}"/>`,
    settings: `<rect x="40" y="40" width="200" height="420" rx="12" fill="#fff" stroke="#e3e1f0"/><rect x="60" y="70" width="140" height="28" rx="8" fill="#ebe7ff"/><rect x="270" y="40" width="490" height="420" rx="12" fill="#fff" stroke="#e3e1f0"/><rect x="300" y="80" width="200" height="14" rx="7" fill="#1c1b3a"/><rect x="680" y="76" width="44" height="24" rx="12" fill="${accent}"/><rect x="300" y="140" width="200" height="14" rx="7" fill="#1c1b3a"/><rect x="680" y="136" width="44" height="24" rx="12" fill="#e3e1f0"/>`,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="#f3f2fa"/>${bars[kind]}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const FIXTURE_PATTERNS = [
  {
    slug: 'calm-three-tier-pricing',
    title: 'Calm three-tier pricing',
    kind: 'pricing',
    creator: 'mira',
    summary: 'One highlighted plan, one action, prices you can read at a glance.',
  },
  {
    slug: 'quiet-metrics-dashboard',
    title: 'Quiet metrics dashboard',
    kind: 'dashboard',
    creator: 'mira',
    summary: 'Two numbers that matter on top, the table underneath.',
  },
  {
    slug: 'one-step-welcome',
    title: 'One-step welcome',
    kind: 'onboarding',
    creator: 'ana',
    summary: 'A single promise, a progress hint and one button.',
  },
  {
    slug: 'grouped-settings-toggles',
    title: 'Grouped settings toggles',
    kind: 'settings',
    creator: 'tomas',
    summary: 'Labels on the left, toggles aligned on one edge.',
  },
] as const;

export async function seedCommunity(sql: Sql): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const p of SEED_PEOPLE) {
    const email = `${p.handle}@seed.1press.dev`;
    await sql`insert into auth.users (email, raw_user_meta_data) values (${email}, ${sql.json({ name: p.name })}) on conflict (email) do nothing`;
    const [u] = await sql<{ id: string }[]>`select id from auth.users where email = ${email}`;
    const id = u!.id;
    ids[p.handle] = id;
    await sql`update profiles set handle = ${p.handle}, name = ${p.name}, bio = ${p.bio}, role = ${p.role},
      specialties = ${p.specialties as unknown as string[]}, location = ${'location' in p ? p.location : null},
      links = ${sql.json([{ label: 'Portfolio', url: `https://example.com/${p.handle}` }])}
      where id = ${id}`;
    if (p.role === 'creator') await sql`select grant_creator(${id})`;
  }

  // Library: reuse a published screen when main's seed exists, else add a fixture app.
  let [app] = await sql<{ id: string }[]>`select id from apps where slug = 'community-fixtures'`;
  if (!app) {
    [app] = await sql<
      { id: string }[]
    >`insert into apps (slug, name, url, credit_name, credit_url, description, status)
      values ('community-fixtures', 'Community fixtures', 'https://1press.com', '1press', 'https://1press.com',
        'Placeholder screens for local development.', 'hidden') returning id`;
  }
  for (const f of FIXTURE_PATTERNS) {
    const exists = await sql`select 1 from patterns where slug = ${f.slug}`;
    if (exists.length) continue;
    const [scr] = await sql<
      { id: string }[]
    >`insert into screens (app_id, image_url, width, height, screen_type, title, source, status)
      values (${app!.id}, ${fixtureScreen(f.kind)}, 800, 500, ${f.kind === 'pricing' ? 'pricing-page' : f.kind}, ${f.title}, 'fixture', 'published') returning id`;
    await sql`insert into patterns (slug, screen_id, creator_id, title, summary, prompt, status, why)
      values (${f.slug}, ${scr!.id}, ${ids[f.creator]!}, ${f.title}, ${f.summary},
        ${`Build a ${f.title.toLowerCase()}. ${f.summary}`}, 'published',
        ${sql.json([{ title: 'One primary action', body: 'Only one button uses the accent color.', principle: 'visual-hierarchy' }])})`;
  }

  // Social graph and pulls.
  const follow = async (a: string, b: string) =>
    sql`insert into follows (user_id, creator_id) values (${ids[a]!}, ${ids[b]!}) on conflict do nothing`;
  await follow('sam', 'mira');
  await follow('lee', 'mira');
  await follow('sam', 'ana');
  await follow('dennis', 'tomas');
  const [seeded] = await sql<
    { c: string }[]
  >`select count(*) as c from pulls where client = 'seed'`;
  if (Number(seeded?.c ?? 0) === 0) {
    const pats = await sql<
      { id: string; creator_id: string }[]
    >`select id, creator_id from patterns where creator_id is not null`;
    const sources = ['copy', 'mcp', 'mcp', 'api', 'export', 'ai_app'];
    let i = 0;
    for (const pt of pats) {
      const n = 20 + ((i * 37) % 60);
      await sql`insert into pulls (item_type, item_id, creator_id, source, client, created_at)
        select 'pattern', ${pt.id}, ${pt.creator_id}, (${sql.array(sources)}::text[])[1 + (g % ${sources.length})], 'seed',
          now() - (g % 28) * interval '1 day' - (g % 24) * interval '1 hour'
        from generate_series(1, ${n}) g`;
      i++;
    }
  }

  // Design systems with versions and version-aware pulls (P6-05).
  await seedSystems(sql, ids);

  // Weekly issue #1 and a public collection (P9-05, P9-06).
  await seedWeekly(sql, ids);

  // A dev invite code: "founding-invite".
  await sql`insert into creator_invites (code_hash, note, created_by, expires_at)
    values (${hashInviteCode('founding-invite')}, 'Seed invite for local development', ${ids.dennis!}, now() + interval '365 days')
    on conflict (code_hash) do nothing`;
  return ids;
}

/**
 * Weekly breakdown #1 (published, not sent) embedding two fixture screens, and Mira's public
 * collection of the seeded patterns. Idempotent: skips what exists.
 */
export async function seedWeekly(sql: Sql, ids: Record<string, string>): Promise<void> {
  const shots = await sql<{ id: string; slug: string; screen_id: string }[]>`
    select p.id, p.slug, p.screen_id from patterns p
    where p.slug in ('calm-three-tier-pricing', 'quiet-metrics-dashboard', 'one-step-welcome', 'grouped-settings-toggles')
    order by p.slug`;
  const by = (slug: string) => shots.find((s) => s.slug === slug);
  const pricing = by('calm-three-tier-pricing');
  const dashboard = by('quiet-metrics-dashboard');
  const existing = await sql`select 1 from weekly_issues where number = 1`;
  if (!existing.length && pricing && dashboard) {
    const body = [
      'Most pricing pages shout. This one is quiet, and it sells better for it. Three plans, one highlighted, one button in the accent color.',
      '## One primary action',
      'Only the middle plan uses the violet. The other two plans use outline buttons, so the eye lands on one choice first.',
      `![The highlighted middle plan](screen:${pricing.screen_id})`,
      '## Numbers you can read',
      [
        '- Prices sit on one baseline, in the same size.',
        '- Feature lists are short: four lines each, no tooltips.',
        '- The yearly toggle sits above the plans, not inside them.',
      ].join('\n'),
      `The same restraint shows up in the [quiet metrics dashboard](/p/${dashboard.slug}): two numbers on top, the table underneath.`,
      `![Two key numbers above one table](screen:${dashboard.screen_id})`,
      '**Take away:** one accent, one action, and type sizes you can count on one hand.',
    ].join('\n\n');
    await sql`insert into weekly_issues (number, slug, title, summary, body, author_id, published_at)
      values (1, '1-the-quiet-pricing-page', 'The quiet pricing page',
        'Why a pricing page with one accent and one action reads faster than one that shouts.',
        ${body}, ${ids.dennis ?? null}, now() - interval '2 days')
      on conflict (number) do nothing`;
  }
  const mira = ids.mira;
  if (mira) {
    const [have] = await sql<
      { id: string }[]
    >`select id from collections where owner_id = ${mira} and title = 'Calm product screens'`;
    if (!have && shots.length) {
      const [c] = await sql<
        { id: string }[]
      >`insert into collections (owner_id, title, description, visibility)
        values (${mira}, 'Calm product screens', 'Screens that do one thing well, with one accent and room to breathe.', 'public')
        returning id`;
      for (const [i, s] of shots.entries()) {
        await sql`insert into collection_items (collection_id, item_type, item_id, position)
          values (${c!.id}, 'pattern', ${s.id}, ${i}) on conflict do nothing`;
      }
    }
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  const sql = createDb(databaseUrl(), 2);
  seedCommunity(sql)
    .then((ids) => console.log(`community seed: ${Object.keys(ids).length} people`))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => sql.end());
}
