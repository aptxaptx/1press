import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { type Command, UsageError, creditText, int } from '../context.js';
import { type Mark, printMarks } from '../marks.js';

interface CheckResult {
  score: number;
  marks: Mark[];
  prompt: string;
  roast?: { headline?: string; lines?: string[]; fixes?: string[] };
  engine?: string;
  learn_url?: string;
  credit?: string | { text?: string };
}

const MAX_BYTES = 200_000;

export const check: Command = {
  name: 'check',
  summary: 'Score UI code against the 1press taste standard',
  help: `Usage: 1press check <file...> [options]
       cat page.tsx | 1press check -

Score HTML, CSS, JSX, TSX or Tailwind against the 1press taste standard.
Prints the score, the marks by severity and a prompt that fixes them.
Your code is not stored.

Options:
  --roast       Add an honest, funny roast of the same findings
  --min <n>     Exit with code 1 if any score is below n (0 to 100)
  --json        Print the raw JSON answer

Examples:
  1press check app/page.tsx
  1press check src/components/*.tsx --min 70
  pbpaste | 1press check - --roast`,
  options: {
    roast: { type: 'boolean' },
    min: { type: 'string' },
    json: { type: 'boolean' },
  },
  async run(ctx, values, positionals) {
    const min = int(values.min, 'min', 0, 100);
    let inputs = positionals;
    if (inputs.length === 0) {
      if (ctx.io.stdinIsTTY) {
        throw new UsageError(
          'Give a file to check, or pipe code in: cat page.tsx | 1press check -',
        );
      }
      inputs = ['-'];
    }
    if (inputs.filter((i) => i === '-').length > 1) {
      throw new UsageError('Read stdin once: use - only one time.');
    }

    const sources: { name: string; filename?: string; code: string }[] = [];
    for (const input of inputs) {
      if (input === '-') {
        sources.push({ name: 'stdin', code: await ctx.io.readStdin() });
        continue;
      }
      const path = resolve(ctx.io.cwd, input);
      let code: string;
      try {
        code = await readFile(path, 'utf8');
      } catch (e) {
        const c = (e as NodeJS.ErrnoException).code;
        throw new UsageError(
          c === 'ENOENT'
            ? `No file at ${input}.`
            : c === 'EISDIR'
              ? `${input} is a folder; give files.`
              : `Could not read ${input}.`,
        );
      }
      sources.push({ name: input, filename: basename(path), code });
    }
    for (const s of sources) {
      if (!s.code.trim()) throw new UsageError(`${s.name} is empty. Nothing to check.`);
      if (Buffer.byteLength(s.code) > MAX_BYTES) {
        throw new UsageError(`${s.name} is over 200 KB. Check one screen or component at a time.`);
      }
    }

    const results: { file: string; result: CheckResult }[] = [];
    for (const s of sources) {
      const result = await ctx.client.post<CheckResult>('/v1/check', {
        code: s.code,
        filename: s.filename,
        roast: Boolean(values.roast),
      });
      results.push({ file: s.name, result });
    }

    if (values.json) {
      const body =
        results.length === 1
          ? results[0]?.result
          : results.map((r) => ({ file: r.file, ...r.result }));
      ctx.out(JSON.stringify(body, null, 2));
    } else {
      const { bold, dim, red, green } = ctx.style;
      results.forEach(({ file, result: r }, i) => {
        if (i > 0) ctx.out();
        const low = min !== undefined && r.score < min;
        const score = `${r.score}/100`;
        ctx.out(
          `${bold(file)}  score ${low ? red(score) : bold(score)}${r.engine ? dim(`  (${r.engine} checker)`) : ''}`,
        );
        ctx.out();
        if (r.roast) {
          if (r.roast.headline) ctx.out(bold(r.roast.headline));
          for (const l of r.roast.lines ?? []) ctx.out(`  ${l}`);
          ctx.out();
        }
        printMarks(ctx, r.marks ?? [], r.learn_url);
        if (r.marks?.length && r.prompt) {
          ctx.out();
          ctx.out(bold('Fix prompt'));
          ctx.out(r.prompt.trimEnd());
        }
        const credit = creditText(r.credit);
        if (credit) {
          ctx.out();
          ctx.out(dim(credit));
        }
        if (min !== undefined) {
          ctx.out(
            low ? red(`Below the minimum of ${min}.`) : green(`Meets the minimum of ${min}.`),
          );
        }
      });
    }
    return min !== undefined && results.some((r) => r.result.score < min) ? 1 : 0;
  },
};
