/**
 * Seed design systems for local development and e2e (P6-05 to P6-07): two creator systems (one
 * with two versions) and one Explorer system, each with a few version-aware pulls. Idempotent:
 * systems are keyed by slug and skipped when they exist.
 */
import type { Sql } from '@1press/db';
import { sampleSystem, sampleTokens, type SystemComponent, type SystemTokens } from './systems';

type SeedSystem = {
  slug: string;
  name: string;
  description: string;
  creator: string | null;
  source: 'creator' | 'explorer';
  /** oldest first; the last one becomes current */
  versions: { tokens: SystemTokens; rules: string[]; prompt: string }[];
  components: SystemComponent[];
  pulls: number;
};

function withColors(
  light: Record<string, string>,
  dark: Record<string, string>,
  extra: Partial<SystemTokens> = {},
): SystemTokens {
  const base = sampleTokens();
  return { ...base, ...extra, color: { light, dark } };
}

const LEDGER_LIGHT = {
  canvas: '#f5f4ef',
  surface: '#ffffff',
  ink: '#1a1f1c',
  muted: '#575e59',
  line: '#e2e1da',
  accent: '#1f6f52',
  'accent-soft': '#e1f0e8',
  success: '#1f7a4d',
  warning: '#8f6210',
  danger: '#b3362f',
};
const LEDGER_DARK = {
  canvas: '#111513',
  surface: '#1a201d',
  ink: '#edf0ed',
  muted: '#a3aca6',
  line: '#2a322e',
  accent: '#5cc79a',
  'accent-soft': '#1d3a2e',
  success: '#4fc48a',
  warning: '#d9a441',
  danger: '#ef7a70',
};

const LEDGER_TYPE: SystemTokens['type'] = {
  fonts: {
    heading: { stack: ['Newsreader', 'Georgia', 'serif'], weight: 500 },
    body: { stack: ['Inter', 'system-ui', 'sans-serif'], weight: 400 },
    mono: { stack: ['JetBrains Mono', 'ui-monospace', 'monospace'], weight: 400 },
  },
  scale: {
    small: { size: 13, lineHeight: 1.5, weight: 400 },
    body: { size: 15, lineHeight: 1.55, weight: 400 },
    title: { size: 24, lineHeight: 1.2, weight: 500, font: 'heading' },
    headline: { size: 36, lineHeight: 1.1, weight: 500, font: 'heading' },
  },
};

const PAPER_LIGHT = {
  canvas: '#faf7f2',
  surface: '#fffdf9',
  ink: '#2a2118',
  muted: '#675b4e',
  line: '#ebe3d7',
  accent: '#b93d0b',
  'accent-soft': '#fbe6d9',
  success: '#2f7a3e',
  warning: '#8a5a00',
  danger: '#b42318',
};
const PAPER_DARK = {
  canvas: '#17130f',
  surface: '#211b15',
  ink: '#f3ece3',
  muted: '#b5a898',
  line: '#362c22',
  accent: '#f2895a',
  'accent-soft': '#43251a',
  success: '#6fcf86',
  warning: '#e8b04f',
  danger: '#f2776b',
};

const COMPONENTS: SystemComponent[] = sampleSystem().components;

export const SEED_SYSTEMS: SeedSystem[] = [
  {
    slug: 'ledger',
    name: 'Ledger',
    description: 'Quiet fintech: paper canvas, deep green accent, numbers that line up.',
    creator: 'mira',
    source: 'creator',
    components: COMPONENTS,
    pulls: 34,
    versions: [
      {
        tokens: withColors({ ...LEDGER_LIGHT, accent: '#2b7a5c' }, LEDGER_DARK, {
          type: LEDGER_TYPE,
        }),
        rules: ['One primary action per screen.', 'Numbers use tabular figures and align right.'],
        prompt:
          'Build this screen with the Ledger design system. Paper canvas, white cards, deep green accent for the one primary action.',
      },
      {
        tokens: withColors(LEDGER_LIGHT, LEDGER_DARK, {
          type: LEDGER_TYPE,
          radius: { control: 6, card: 10, pill: 9999 },
          shadow: { float: '0 8px 24px rgba(26, 31, 28, 0.10)' },
        }),
        rules: [
          'One primary action per screen.',
          'Numbers use tabular figures and align right.',
          'Tables before charts: show the exact value first.',
          'Keep every spacing value on the 4px grid.',
        ],
        prompt:
          'Build this screen with the Ledger design system. Use the paper canvas for the page and white surface for cards. Headlines in Newsreader 500, body in Inter 400 at 15px. Deep green accent for the one primary action only. Tables before charts, numbers right aligned with tabular figures, 6px radius on controls and 10px on cards.',
      },
    ],
  },
  {
    slug: 'paper-type',
    name: 'Paper Type',
    description: 'Editorial and warm: a big serif, a rust accent and generous margins.',
    creator: 'tomas',
    source: 'creator',
    components: COMPONENTS,
    pulls: 21,
    versions: [
      {
        tokens: withColors(PAPER_LIGHT, PAPER_DARK, {
          type: {
            fonts: {
              heading: { stack: ['Fraunces', 'Georgia', 'serif'], weight: 600 },
              body: { stack: ['IBM Plex Sans', 'system-ui', 'sans-serif'], weight: 400 },
            },
            scale: {
              small: { size: 14, lineHeight: 1.6, weight: 400 },
              body: { size: 17, lineHeight: 1.65, weight: 400 },
              title: { size: 30, lineHeight: 1.15, weight: 600, font: 'heading' },
              display: { size: 60, lineHeight: 1.05, weight: 600, font: 'heading' },
            },
          },
          spacing: { base: 8, scale: { '1': 8, '2': 16, '3': 24, '4': 32, '6': 48, '8': 64 } },
          radius: { control: 4, card: 4, pill: 9999 },
          shadow: {},
          motion: {
            duration: { fast: 120, base: 220 },
            easing: { out: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
          },
        }),
        rules: [
          'Type does the work: one large serif headline per screen.',
          'Rust accent only for the primary action and links.',
          'No shadows; separate with hairlines and space.',
        ],
        prompt:
          'Build this screen with the Paper Type design system. Warm paper canvas, Fraunces 600 headlines, IBM Plex Sans body at 17px with 1.65 line height. Rust accent only for the primary action and links. No shadows, 4px radius, an 8px spacing grid and generous margins.',
      },
    ],
  },
  {
    slug: 'lavender-press',
    name: 'Lavender Press',
    description: 'Soft lavender canvas, warm serif headlines and one violet accent.',
    creator: null,
    source: 'explorer',
    components: COMPONENTS,
    pulls: 12,
    versions: [
      {
        tokens: sampleTokens(),
        rules: sampleSystem().rules,
        prompt: sampleSystem().prompt,
      },
    ],
  },
];

export async function seedSystems(sql: Sql, ids: Record<string, string>): Promise<number> {
  let added = 0;
  for (const s of SEED_SYSTEMS) {
    const exists = await sql`select 1 from systems where slug = ${s.slug}`;
    if (exists.length) continue;
    const creatorId = s.creator ? (ids[s.creator] ?? null) : null;
    const [row] = await sql<{ id: string }[]>`
      insert into systems (slug, name, description, owner_id, creator_id, source, visibility, status)
      values (${s.slug}, ${s.name}, ${s.description}, ${creatorId}, ${creatorId}, ${s.source},
        'public', 'published')
      returning id`;
    let vid = '';
    let n = 0;
    for (const v of s.versions) {
      n++;
      const [ver] = await sql<{ id: string }[]>`
        insert into system_versions (system_id, version, tokens, components, rules, prompt, created_at)
        values (${row!.id}, ${n}, ${sql.json(v.tokens as never)}, ${sql.json(s.components as never)},
          ${sql.json(v.rules as never)}, ${v.prompt}, now() - ${(s.versions.length - n) * 14} * interval '1 day')
        returning id`;
      vid = ver!.id;
    }
    await sql`update systems set current_version_id = ${vid} where id = ${row!.id}`;
    const sources = ['copy', 'mcp', 'export', 'mcp', 'api'];
    await sql`insert into pulls (item_type, item_id, version_id, creator_id, source, client, created_at)
      select 'system', ${row!.id}, ${vid}, ${creatorId}, (${sql.array(sources)}::text[])[1 + (g % ${sources.length})],
        'seed', now() - (g % 20) * interval '1 day'
      from generate_series(1, ${s.pulls}) g`;
    added++;
  }
  return added;
}
