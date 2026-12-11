import type { Client } from './api.js';
import type { Io } from './io.js';
import type { Style } from './style.js';

export interface Ctx {
  io: Io;
  client: Client;
  style: Style;
  /** Write a line to stdout. */
  out(line?: string): void;
  /** Write a line to stderr. */
  err(line?: string): void;
}

export type OptionSpec = Record<
  string,
  { type: 'string' | 'boolean'; short?: string; multiple?: boolean }
>;

export type Values = Record<string, string | boolean | (string | boolean)[] | undefined>;

export interface Command {
  name: string;
  summary: string;
  help: string;
  options: OptionSpec;
  run(ctx: Ctx, values: Values, positionals: string[]): Promise<number>;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export interface Credit {
  text?: string;
}

/** Credit arrives as `{ text }` on most endpoints and as a plain string on /v1/check. */
export function creditText(c: Credit | string | undefined | null): string {
  if (!c) return '';
  return typeof c === 'string' ? c : (c.text ?? '');
}

export function str(v: Values[string]): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

export function int(v: Values[string], name: string, min: number, max: number): number | undefined {
  const s = str(v);
  if (s === undefined) return undefined;
  const n = Number(s);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new UsageError(`--${name} must be a whole number from ${min} to ${max}.`);
  }
  return n;
}
