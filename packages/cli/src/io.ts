/** Everything the CLI touches outside itself, so tests can run it in-process. */
export interface Out {
  write(s: string): unknown;
  isTTY?: boolean;
}

export interface Io {
  env: Record<string, string | undefined>;
  cwd: string;
  stdout: Out;
  stderr: Out;
  stdinIsTTY: boolean;
  readStdin(): Promise<string>;
  sleep(ms: number): Promise<void>;
  now(): number;
  fetch: typeof fetch;
}

export function processIo(): Io {
  return {
    env: process.env,
    cwd: process.cwd(),
    stdout: process.stdout,
    stderr: process.stderr,
    stdinIsTTY: Boolean(process.stdin.isTTY),
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const c of process.stdin) chunks.push(Buffer.from(c as Buffer));
      return Buffer.concat(chunks).toString('utf8');
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: () => Date.now(),
    fetch: globalThis.fetch,
  };
}
