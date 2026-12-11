/**
 * Press scoring: taste-standard rules (CLAUDE.md sections 5 and 13) applied to a captured page.
 * Lane-local until main's taste rules v1 (P1-12) land; then this delegates to them.
 * STUB: filled in by the press scoring workstream.
 */
import type { PageSample, TasteResult } from '../sample';

export function scorePage(_sample: PageSample): TasteResult {
  return { score: 50, marks: [], rules: {} };
}

/** The top marks shown on a press result: most severe first, one per rule, at most `n`. */
export function topMarks(result: TasteResult, n = 5): TasteResult['marks'] {
  return result.marks.slice(0, n);
}
