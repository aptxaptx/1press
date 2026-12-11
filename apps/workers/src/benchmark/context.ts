/**
 * The 1press context injected into "with 1press" runs: what the MCP returns for the brief's
 * screen type (search_patterns + get_pattern), plus the taste standard. Read straight from the
 * database so the benchmark does not depend on the Rust service being up.
 */
import type { Sql } from '@1press/db';
import type { Brief } from '@1press/taste/benchmark/briefs';
import type { ContextSource } from './runner';

export const TASTE_STANDARD = [
  'Taste standard (1press.com/standard):',
  '- One primary action per screen; clear hierarchy through size and contrast.',
  '- Restraint: about 4 type sizes, 2 weights, 1 accent color, a 4px spacing grid.',
  '- Real content: no hype copy, decorative gradients or emoji icons.',
  '- Accessible: 4.5:1 text contrast, 44px targets, visible focus.',
].join('\n');

interface PatternHit {
  slug: string;
  title: string;
  prompt: string;
  tokens: Record<string, unknown>;
  why: { title: string; body: string }[];
  app_name: string | null;
}

export function formatContext(hits: PatternHit[]): string {
  const parts = [TASTE_STANDARD];
  for (const h of hits) {
    parts.push(
      [
        `Pattern: ${h.title}${h.app_name ? ` (from ${h.app_name}, credited on 1press.com/p/${h.slug})` : ''}`,
        ...h.why.slice(0, 4).map((w) => `- Why it works: ${w.title}. ${w.body}`),
        h.prompt ? `Prompt: ${h.prompt}` : '',
        Object.keys(h.tokens ?? {}).length ? `Tokens: ${JSON.stringify(h.tokens)}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return parts.join('\n\n');
}

export function dbContext(sql: Sql, perBrief = 2): ContextSource {
  return async (brief: Brief) => {
    const hits = await sql<PatternHit[]>`
      select p.slug, p.title, p.prompt, p.tokens, p.why, a.name as app_name
      from patterns p join screens s on s.id = p.screen_id left join apps a on a.id = s.app_id
      where p.status = 'published' and s.screen_type = ${brief.screenType}
      order by p.rubric_avg desc nulls last, p.featured_at desc nulls last
      limit ${perBrief}`;
    return {
      text: formatContext(hits),
      refs: { source: hits.length ? 'patterns' : 'standard', patterns: hits.map((h) => h.slug) },
    };
  };
}
