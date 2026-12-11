import { type Command, UsageError, int, str } from '../context.js';
import { type Mark, printMarks } from '../marks.js';

interface PressResult {
  id: string;
  status: string;
  done: boolean;
  url?: string | null;
  taste?: string;
  score?: number | null;
  marks?: Mark[] | null;
  prompt?: string | null;
  result_url: string;
  error?: string | null;
  note?: string;
}

const POLL_MS = 2000;

export const press: Command = {
  name: 'press',
  summary: 'Press my app: score a public page and get a prompt in a chosen taste',
  help: `Usage: 1press press <url> [options]

Press a public page: 1press captures it, scores it, reprints it in the
taste you pick and gives you a prompt that makes your app match.
3 free presses a day without a key.

Options:
  --taste <taste>   linear, stripe, things, arc, a design system slug,
                    or surprise (default)
  --wait <seconds>  How long to wait for the result, 5 to 600 (default 45)
  --json            Print the raw JSON answer

Examples:
  1press press https://example.com
  1press press https://example.com --taste linear --wait 90`,
  options: {
    taste: { type: 'string' },
    wait: { type: 'string', short: 'w' },
    json: { type: 'boolean' },
  },
  async run(ctx, values, positionals) {
    const url = positionals[0];
    if (!url || positionals.length > 1) {
      throw new UsageError('Give one public link to press, like: 1press press https://example.com');
    }
    if (!/^https?:\/\/[^\s/]+/i.test(url)) {
      throw new UsageError('Give a full public link that starts with http:// or https://.');
    }
    const wait = int(values.wait, 'wait', 5, 600) ?? 45;
    const taste = str(values.taste);
    const deadline = ctx.io.now() + wait * 1000;
    const firstWait = Math.min(wait, 20);

    ctx.err(`Pressing ${url}${taste ? ` in the taste of ${taste}` : ''}...`);
    let r = await ctx.client.post<PressResult>(
      '/v1/press',
      { url, taste, wait: firstWait },
      (firstWait + 20) * 1000,
    );
    let last = r.status;
    while (!r.done && r.status !== 'failed' && ctx.io.now() < deadline) {
      await ctx.io.sleep(POLL_MS);
      r = await ctx.client.get<PressResult>(`/v1/press/${encodeURIComponent(r.id)}`);
      if (r.status !== last) {
        ctx.err(`  ${r.status}`);
        last = r.status;
      }
    }

    if (values.json) {
      ctx.out(JSON.stringify(r, null, 2));
      return r.done ? 0 : 1;
    }
    if (r.status === 'failed') {
      ctx.err(`The press failed. ${r.error ?? ''}`.trim());
      ctx.err(`Details: ${r.result_url}`);
      return 1;
    }
    if (!r.done) {
      ctx.err(`Still pressing after ${wait} seconds. Follow it at ${r.result_url}`);
      ctx.err(`Or run again with a longer --wait.`);
      return 1;
    }

    const { bold, dim } = ctx.style;
    ctx.out(
      `${bold(r.url ?? url)}  score ${bold(`${r.score ?? '?'}/100`)}${r.taste ? dim(`  taste: ${r.taste}`) : ''}`,
    );
    ctx.out();
    printMarks(ctx, r.marks ?? []);
    if (r.prompt) {
      ctx.out();
      ctx.out(bold('Prompt'));
      ctx.out(r.prompt.trimEnd());
    }
    ctx.out();
    ctx.out(`Result: ${r.result_url}`);
    if (r.note) ctx.out(dim(r.note));
    return 0;
  },
};
