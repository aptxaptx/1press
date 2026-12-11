import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Io } from '../src/io.js';
import { run } from '../src/main.js';

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  env?: Record<string, string | undefined>;
  cwd?: string;
  stdin?: string;
  tty?: boolean;
}

export async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), '1press-cli-'));
}

/** Run the CLI in-process against `api`, with a fake clock so polling is instant. */
export async function cli(api: string, argv: string[], o: RunOptions = {}): Promise<RunResult> {
  let stdout = '';
  let stderr = '';
  let clock = 1_000_000;
  const io: Io = {
    env: { ONEPRESS_API_URL: api, ...o.env },
    cwd: o.cwd ?? process.cwd(),
    stdout: { write: (s: string) => (stdout += s), isTTY: o.tty ?? false },
    stderr: { write: (s: string) => (stderr += s), isTTY: o.tty ?? false },
    stdinIsTTY: o.stdin === undefined,
    readStdin: async () => o.stdin ?? '',
    sleep: async (ms) => {
      clock += ms;
    },
    now: () => clock,
    fetch: globalThis.fetch,
  };
  const code = await run(argv, io);
  return { code, stdout, stderr };
}
