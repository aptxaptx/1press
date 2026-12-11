/**
 * Score pasted code: 100 minus weighted marks, capped per rule so one rule cannot sink the
 * score alone, floored at 5.
 */
import type { Mark, Severity, TasteResult } from '@1press/taste';
import { parseCode } from './parse';
import type { CodeFacts } from './parse';
import { RULES, runCodeRules } from './rules';

export const SEVERITY_WEIGHT: Record<Severity, number> = { high: 12, medium: 6, low: 2 };
/** Most points one rule can take off. */
export const RULE_CAP = 20;
export const SCORE_FLOOR = 5;

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
const RULE_ORDER: Record<string, number> = Object.fromEntries(RULES.map((r, i) => [r.id, i]));

export function sortMarks(marks: Mark[]): Mark[] {
  return [...marks].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      (RULE_ORDER[a.rule] ?? 99) - (RULE_ORDER[b.rule] ?? 99),
  );
}

/** Score a list of marks into a TasteResult. */
export function scoreMarks(marks: Mark[]): TasteResult {
  const lost: Record<string, number> = {};
  for (const m of marks) lost[m.rule] = (lost[m.rule] ?? 0) + SEVERITY_WEIGHT[m.severity];
  let total = 0;
  const rules: Record<string, number> = {};
  for (const r of RULES) rules[r.id] = 1;
  for (const [rule, pts] of Object.entries(lost)) {
    const capped = Math.min(RULE_CAP, pts);
    total += capped;
    rules[rule] = Math.round((1 - capped / RULE_CAP) * 100) / 100;
  }
  const score = Math.max(SCORE_FLOOR, Math.min(100, Math.round(100 - total)));
  return { score, marks: sortMarks(marks), rules };
}

export interface CodeCheck {
  result: TasteResult;
  facts: CodeFacts;
}

/** Parse and score pasted code, keeping the parsed facts for the UI. Never throws. */
export function checkCode(input: unknown, filename?: string): CodeCheck {
  const facts = parseCode(input, filename);
  return { result: scoreMarks(runCodeRules(facts)), facts };
}

/** Parse and score pasted code. Never throws. */
export function scoreCode(input: unknown, filename?: string): TasteResult {
  return checkCode(input, filename).result;
}
