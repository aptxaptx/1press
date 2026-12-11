import { parseArgs } from 'node:util';
import { ApiError, Client, friendlyError } from './api.js';
import { check } from './commands/check.js';
import { pattern } from './commands/pattern.js';
import { press } from './commands/press.js';
import { pull } from './commands/pull.js';
import { search } from './commands/search.js';
import { type Command, type Ctx, type OptionSpec, UsageError, str } from './context.js';
import type { Io } from './io.js';
import { makeStyle } from './style.js';
import { DEFAULT_API_URL, SITE_URL, VERSION } from './version.js';

export const COMMANDS: Command[] = [search, pull, pattern, check, press];

const GLOBAL: OptionSpec = {
  api: { type: 'string' },
  key: { type: 'string' },
  'no-color': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

const GLOBAL_HELP = `Global options:
  --key <key>     API key (or set ONEPRESS_API_KEY). Optional for public items
  --api <url>     API base URL (or set ONEPRESS_API_URL). Default ${DEFAULT_API_URL}
  --no-color      Plain output (also when NO_COLOR is set or output is piped)
  -h, --help      Help for a command
  -v, --version   Print the version`;

function mainHelp(): string {
  const width = Math.max(...COMMANDS.map((c) => c.name.length));
  const list = COMMANDS.map((c) => `  ${c.name.padEnd(width)}  ${c.summary}`).join('\n');
  return `1press ${VERSION}: taste, in one press.

Usage: 1press <command> [options]

Commands:
${list}

${GLOBAL_HELP}

Run 1press <command> --help for details. Docs: ${SITE_URL}/docs/cli`;
}

export async function run(argv: string[], io: Io): Promise<number> {
  const out = (line = '') => void io.stdout.write(`${line}\n`);
  const err = (line = '') => void io.stderr.write(`${line}\n`);

  const first = argv[0];
  if (first === undefined || first === '--help' || first === '-h' || first === 'help') {
    const target = first === 'help' ? COMMANDS.find((c) => c.name === argv[1]) : undefined;
    out(target ? `${target.help}\n\n${GLOBAL_HELP}` : mainHelp());
    return 0;
  }
  if (first === '--version' || first === '-v') {
    out(VERSION);
    return 0;
  }
  const cmd = COMMANDS.find((c) => c.name === first);
  if (!cmd) {
    err(`Unknown command "${first}". Commands: ${COMMANDS.map((c) => c.name).join(', ')}.`);
    err('Run 1press --help to see what each one does.');
    return 2;
  }

  let values: Record<string, string | boolean | (string | boolean)[] | undefined>;
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({
      args: argv.slice(1),
      options: { ...GLOBAL, ...cmd.options },
      allowPositionals: true,
      strict: true,
    }));
  } catch (e) {
    err(`${(e as Error).message.split('\n')[0]}`);
    err(`Run 1press ${cmd.name} --help for usage.`);
    return 2;
  }
  if (values.help) {
    out(`${cmd.help}\n\n${GLOBAL_HELP}`);
    return 0;
  }
  if (values.version) {
    out(VERSION);
    return 0;
  }

  const key = str(values.key) ?? io.env.ONEPRESS_API_KEY;
  const client = new Client({
    baseUrl: str(values.api) ?? (io.env.ONEPRESS_API_URL || DEFAULT_API_URL),
    key,
    fetch: io.fetch,
  });
  const ctx: Ctx = {
    io,
    client,
    style: makeStyle(io, Boolean(values['no-color'])),
    out,
    err,
  };

  try {
    return await cmd.run(ctx, values, positionals);
  } catch (e) {
    if (e instanceof UsageError) {
      err(e.message);
      return 2;
    }
    if (e instanceof ApiError) {
      err(friendlyError(e, Boolean(client.key)));
      return 1;
    }
    err(`Something went wrong: ${(e as Error).message ?? String(e)}`);
    return 1;
  }
}
