/** The one Copy prompt on a press result: make the real app match the chosen taste and fix the top marks. */
import type { Mark } from '../sample';
import type { Taste } from './types';

export function pressPrompt(args: {
  taste: Taste;
  url: string | null;
  marks: Mark[];
  resultUrl?: string;
}): string {
  const { taste, url, marks } = args;
  const where = url ? `the app at ${url}` : 'this app';
  const fixes = marks.slice(0, 5).map((m, i) => `${i + 1}. ${m.title}. ${m.fix}`);
  return [
    `Restyle ${where} in a ${taste.label.toLowerCase()} taste. Keep every feature, route and piece of real content; change only the visual design.`,
    '',
    fixes.length ? 'Fix these first:' : '',
    ...fixes,
    fixes.length ? '' : '',
    taste.masterPrompt,
    args.resultUrl ? `Before and after: ${args.resultUrl}` : '',
  ]
    .filter((l, i, all) => !(l === '' && all[i - 1] === ''))
    .join('\n')
    .trim();
}
