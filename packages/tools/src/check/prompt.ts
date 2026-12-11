/**
 * Fix prompt for the taste checker: each mark's fix in priority order, then the chosen taste or
 * the member's own system, then the taste-standard baseline.
 */
import type { TasteResult } from '@1press/taste';
import { sortMarks } from './score';

export interface FixPromptOptions {
  /** A taste from the library, e.g. { name: "Linear", tokens: "canvas #f7f8f8, accent #5e6ad2, ..." }. */
  taste?: { name: string; tokens: string };
  /** The member's own design system as plain text (tokens and rules). */
  system?: string;
}

export const BASELINE_RULES = [
  'One primary action per screen; clear hierarchy through size and contrast.',
  'Restraint: about 4 type sizes, 2 weights, 1 accent color, a 4px spacing grid.',
  'Real content: no hype copy, decorative gradients or emoji icons.',
  'Accessible: 4.5:1 text contrast, 44px touch targets, visible focus.',
];

export function fixPrompt(result: TasteResult, opts: FixPromptOptions = {}): string {
  const lines: string[] = [];
  const marks = sortMarks(result.marks);
  lines.push(
    `Improve the design of this UI. It scored ${result.score}/100 on the 1press taste standard.`,
  );
  lines.push('');
  if (marks.length) {
    lines.push('Fix these, in this order:');
    marks.forEach((m, i) => {
      lines.push(`${i + 1}. ${m.title} (${m.severity}): ${m.fix}`);
    });
  } else {
    lines.push('No problems were found. Keep the current structure and only tighten details.');
  }
  const system = opts.system?.trim();
  if (opts.taste || system) {
    lines.push('');
    lines.push('Follow this design system:');
    if (opts.taste) lines.push(`${opts.taste.name} taste: ${opts.taste.tokens.trim()}`);
    if (system) lines.push(system);
  }
  lines.push('');
  lines.push('Always keep the taste-standard baseline:');
  for (const r of BASELINE_RULES) lines.push(`- ${r}`);
  lines.push('');
  lines.push(
    'Keep the content and behavior the same; change only the design. Taste standard: https://1press.com/standard',
  );
  return lines.join('\n');
}
