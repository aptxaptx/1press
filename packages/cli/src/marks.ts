import type { Ctx } from './context.js';

export interface Mark {
  rule?: string;
  severity?: string;
  title?: string;
  message?: string;
  detail?: string;
  fix?: string;
  learn?: string;
  learn_url?: string;
}

const ORDER = ['critical', 'high', 'major', 'medium', 'minor', 'low', 'info'];

const rank = (s: string) => {
  const i = ORDER.indexOf(s);
  return i === -1 ? ORDER.length : i;
};

function learnLink(m: Mark, learnBase?: string): string | undefined {
  const l = m.learn_url || m.learn;
  if (!l) return undefined;
  if (/^https?:\/\//.test(l)) return l;
  if (!learnBase) return l;
  return `${learnBase.replace(/\/+$/, '')}/${l.replace(/^\/+/, '').replace(/^learn\//, '')}`;
}

/** Marks grouped by severity, most severe first. */
export function printMarks(ctx: Ctx, marks: Mark[], learnBase?: string): void {
  if (marks.length === 0) {
    ctx.out(ctx.style.green('No marks. Nothing to fix against the taste standard.'));
    return;
  }
  const groups = new Map<string, Mark[]>();
  for (const m of marks) {
    const sev = (m.severity || 'other').toLowerCase();
    groups.set(sev, [...(groups.get(sev) ?? []), m]);
  }
  const sevs = [...groups.keys()].sort((a, b) => rank(a) - rank(b));
  for (const sev of sevs) {
    const list = groups.get(sev) ?? [];
    const label = `${sev[0]?.toUpperCase()}${sev.slice(1)} (${list.length})`;
    const paint =
      rank(sev) <= 2 ? ctx.style.red : rank(sev) <= 3 ? ctx.style.yellow : ctx.style.dim;
    ctx.out(ctx.style.bold(paint(label)));
    for (const m of list) {
      const title = m.title || m.message || m.rule || 'Mark';
      ctx.out(`  - ${title}${m.detail ? `. ${m.detail}` : ''}`);
      if (m.fix) ctx.out(`    Fix: ${m.fix}`);
      const link = learnLink(m, learnBase);
      if (link) ctx.out(ctx.style.dim(`    Learn: ${link}`));
    }
  }
}
