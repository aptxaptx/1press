import { type Command, type Credit, UsageError, creditText, int, str } from '../context.js';

interface ScreenItem {
  title?: string | null;
  app?: { name?: string; slug?: string };
  screen_type?: string | null;
  platform?: string;
  theme?: string;
  url?: string;
  credit?: Credit;
  pattern?: { slug?: string } | null;
}
interface PatternItem {
  slug: string;
  title?: string;
  app?: { name?: string };
  screen_type?: string | null;
  why_summary?: string;
  url?: string;
  credit?: Credit;
}
interface SystemItem {
  slug: string;
  name?: string;
  description?: string | null;
  version?: number | null;
  url?: string;
  credit?: Credit;
}
interface Page<T> {
  items?: T[];
  total?: number;
}

const TYPES = ['screens', 'patterns', 'systems'] as const;
type Kind = (typeof TYPES)[number];

const human = (s?: string | null) => (s ? s.replace(/[-_]/g, ' ') : '');

export const search: Command = {
  name: 'search',
  summary: 'Search screens, patterns or design systems',
  help: `Usage: 1press search <query...> [options]

Search the 1press library. Results carry the credit for who made them.

Options:
  --type <type>   screens (default), patterns or systems
  --limit <n>     How many results, 1 to 50 (default 10)
  --json          Print the raw JSON answer

Examples:
  1press search dark pricing page with yearly toggle
  1press search onboarding --type patterns
  1press search linear --type systems`,
  options: {
    type: { type: 'string', short: 't' },
    limit: { type: 'string', short: 'n' },
    json: { type: 'boolean' },
  },
  async run(ctx, values, positionals) {
    const q = positionals.join(' ').trim();
    if (!q) throw new UsageError('Add something to search for, like: 1press search pricing page');
    const type = (str(values.type) ?? 'screens') as Kind;
    if (!TYPES.includes(type)) {
      throw new UsageError(`--type must be screens, patterns or systems, not "${type}".`);
    }
    const limit = int(values.limit, 'limit', 1, 50) ?? 10;
    const path = type === 'screens' ? '/v1/search' : `/v1/${type}`;
    const page = await ctx.client.get<Page<unknown>>(path, { q, limit });

    if (values.json) {
      ctx.out(JSON.stringify(page, null, 2));
      return 0;
    }
    const items = (page.items ?? []).slice(0, limit);
    if (items.length === 0) {
      ctx.out(`No ${type} found for "${q}". Try fewer words or another --type.`);
      return 0;
    }
    const { bold, dim } = ctx.style;
    for (const raw of items) {
      if (type === 'screens') {
        const it = raw as ScreenItem;
        const title = it.title || human(it.screen_type) || 'Screen';
        const meta = [it.app?.name, human(it.screen_type), it.platform, it.theme]
          .filter(Boolean)
          .filter((v, i, a) => a.indexOf(v) === i && v !== title);
        ctx.out(`${bold(title)}${meta.length ? `  ${meta.join(' · ')}` : ''}`);
        if (it.url) ctx.out(`  ${it.url}`);
        if (it.pattern?.slug) ctx.out(`  Prompt: npx 1press pattern ${it.pattern.slug}`);
        if (creditText(it.credit)) ctx.out(dim(`  ${creditText(it.credit)}`));
      } else if (type === 'patterns') {
        const it = raw as PatternItem;
        const meta = [it.app?.name, human(it.screen_type)].filter(Boolean);
        ctx.out(`${bold(it.title || it.slug)}${meta.length ? `  ${meta.join(' · ')}` : ''}`);
        if (it.why_summary) ctx.out(`  ${it.why_summary}`);
        if (it.url) ctx.out(`  ${it.url}`);
        ctx.out(`  Prompt: npx 1press pattern ${it.slug}`);
        if (creditText(it.credit)) ctx.out(dim(`  ${creditText(it.credit)}`));
      } else {
        const it = raw as SystemItem;
        const v = it.version ? ` v${it.version}` : '';
        ctx.out(`${bold(it.name || it.slug)}${v}`);
        if (it.description) ctx.out(`  ${it.description}`);
        if (it.url) ctx.out(`  ${it.url}`);
        ctx.out(`  Pull: npx 1press pull ${it.slug}`);
        if (creditText(it.credit)) ctx.out(dim(`  ${creditText(it.credit)}`));
      }
      ctx.out();
    }
    const total = page.total ?? items.length;
    ctx.out(dim(`${items.length} of ${total} ${type}.`));
    return 0;
  },
};
