import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { upsertSection, type UpsertAction } from '../claude-md.js';
import { type Command, type Credit, type Ctx, UsageError, creditText, str } from '../context.js';
import { KEYS_URL } from '../version.js';

export const FORMATS = [
  'css',
  'json',
  'tailwind',
  'shadcn',
  'react-native',
  'figma',
  'claude-md',
  'cursorrules',
] as const;
type Format = (typeof FORMATS)[number];

interface SystemExport {
  slug: string;
  name: string;
  version: number;
  format: string;
  filename: string;
  content: string;
  url: string;
  credit?: Credit;
}

/** Comment syntax per format, used only if an export ever arrives without its credit line. */
const COMMENT: Partial<Record<Format, (s: string) => string>> = {
  css: (s) => `/* ${s} */`,
  shadcn: (s) => `/* ${s} */`,
  tailwind: (s) => `// ${s}`,
  'react-native': (s) => `// ${s}`,
  cursorrules: (s) => `# ${s}`,
  'claude-md': (s) => s,
};

function withCredit(sys: SystemExport, format: Format): string {
  const content = sys.content;
  if (content.includes(sys.url)) return content;
  const comment = COMMENT[format];
  if (!comment) return content;
  const credit = creditText(sys.credit);
  const line = `${sys.name} v${sys.version} from 1press: ${sys.url}${credit ? ` (${credit})` : ''}`;
  return `${comment(line)}\n${content}`;
}

async function readOrNull(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

const ACTION_TEXT: Record<UpsertAction, string> = {
  created: 'created with the 1press section',
  added: '1press section added at the end',
  replaced: '1press section replaced',
  unchanged: 'already up to date',
};

async function fetchSystem(ctx: Ctx, mine: boolean, id: string, format: Format) {
  return mine
    ? ctx.client.get<SystemExport>('/v1/me/system', { format })
    : ctx.client.get<SystemExport>(`/v1/systems/${encodeURIComponent(id)}`, { format });
}

export const pull: Command = {
  name: 'pull',
  summary: 'Pull a design system into this repo as tokens.css and CLAUDE.md',
  help: `Usage: 1press pull <system> [options]
       1press pull --mine [options]

Write a design system's tokens into your repo, and add or refresh a 1press
section in CLAUDE.md so your AI assistant follows it. The rest of CLAUDE.md
is left as it was. Run it again to update.

Options:
  --dir <path>      Where to write (default: current folder)
  --format <f>      css (default), json, tailwind, shadcn, react-native,
                    figma, claude-md or cursorrules
  --no-claude-md    Do not touch CLAUDE.md
  --mine            Your active workspace system (needs an API key)

Examples:
  npx 1press pull linear-inspired
  npx 1press pull stripe-inspired --format tailwind --dir web
  ONEPRESS_API_KEY=1p_... npx 1press pull --mine`,
  options: {
    dir: { type: 'string', short: 'd' },
    format: { type: 'string', short: 'f' },
    'no-claude-md': { type: 'boolean' },
    mine: { type: 'boolean' },
  },
  async run(ctx, values, positionals) {
    const mine = Boolean(values.mine);
    const id = positionals.join(' ').trim();
    if (mine && id) throw new UsageError('Use either a system name or --mine, not both.');
    if (!mine && !id) {
      throw new UsageError(
        'Say which system to pull, like: 1press pull linear-inspired. Find one with: 1press search <words> --type systems',
      );
    }
    if (mine && !ctx.client.key) {
      throw new UsageError(
        `--mine needs an API key. Create one at ${KEYS_URL}, then set ONEPRESS_API_KEY or pass --key.`,
      );
    }
    const format = (str(values.format) ?? 'css') as Format;
    if (!FORMATS.includes(format)) {
      throw new UsageError(`--format must be one of ${FORMATS.join(', ')}.`);
    }
    const dir = resolve(ctx.io.cwd, str(values.dir) ?? '.');
    const wantClaudeMd = !values['no-claude-md'];
    const show = (p: string) => {
      const rel = relative(ctx.io.cwd, p);
      return rel && !rel.startsWith('..') ? rel : p;
    };

    const main = await fetchSystem(ctx, mine, id, format);
    const lines: string[] = [];
    await mkdir(dir, { recursive: true });

    if (format !== 'claude-md') {
      const path = join(dir, main.filename || 'tokens.css');
      const before = await readOrNull(path);
      const content = withCredit(main, format);
      await writeFile(path, content.endsWith('\n') ? content : `${content}\n`);
      lines.push(`  ${before === null ? 'wrote' : 'updated'} ${show(path)}`);
    }

    if (wantClaudeMd || format === 'claude-md') {
      const md = format === 'claude-md' ? main : await fetchSystem(ctx, mine, id, 'claude-md');
      const path = join(dir, 'CLAUDE.md');
      const before = await readOrNull(path);
      const { content, action } = upsertSection(before, withCredit(md, 'claude-md'));
      if (action !== 'unchanged') await writeFile(path, content);
      lines.push(`  ${show(path)}: ${ACTION_TEXT[action]}`);
    }

    ctx.out(`Pulled ${ctx.style.bold(`${main.name} v${main.version}`)} from 1press.`);
    for (const l of lines) ctx.out(l);
    const credit = creditText(main.credit);
    if (credit) ctx.out(ctx.style.dim(credit));
    ctx.out(ctx.style.dim(main.url));
    return 0;
  },
};
