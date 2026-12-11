import { type Command, type Credit, UsageError, creditText, str } from '../context.js';

export const TOOLS = ['claude-code', 'cursor', 'lovable', 'v0', 'bolt', 'replit'] as const;

interface PatternDetail {
  slug: string;
  title: string;
  prompt: string;
  url: string;
  credit?: Credit;
}

export const pattern: Command = {
  name: 'pattern',
  summary: "Print a pattern's prompt, ready to paste or pipe",
  help: `Usage: 1press pattern <slug> [options]

Print the prompt for a pattern. Only the prompt goes to stdout, so you can
pipe it straight into your clipboard or AI tool.

Options:
  --tool <tool>   Tune the prompt for claude-code, cursor, lovable, v0,
                  bolt or replit
  --json          Print the whole pattern as JSON

Examples:
  1press pattern stripe-pricing-toggle | pbcopy
  1press pattern linear-settings --tool cursor`,
  options: {
    tool: { type: 'string' },
    json: { type: 'boolean' },
  },
  async run(ctx, values, positionals) {
    const slug = positionals.join(' ').trim();
    if (!slug) {
      throw new UsageError(
        'Say which pattern, like: 1press pattern stripe-pricing-toggle. Find one with: 1press search <words> --type patterns',
      );
    }
    const tool = str(values.tool);
    if (tool !== undefined && !(TOOLS as readonly string[]).includes(tool)) {
      throw new UsageError(`--tool must be one of ${TOOLS.join(', ')}.`);
    }
    const p = await ctx.client.get<PatternDetail>(`/v1/patterns/${encodeURIComponent(slug)}`, {
      tool,
    });
    if (values.json) {
      ctx.out(JSON.stringify(p, null, 2));
      return 0;
    }
    let prompt = p.prompt.trimEnd();
    if (!prompt.includes(p.url)) {
      const credit = creditText(p.credit);
      prompt += `\n\nFrom 1press: ${p.url}${credit ? ` (${credit})` : ''}`;
    }
    ctx.out(prompt);
    return 0;
  },
};
