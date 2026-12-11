import type { Mark, Severity, TasteResult } from '@1press/taste';
import type { Roast } from '@1press/tools/check/roast';
import { principleHref } from '@1press/tools/learn/principles';

/** Browser-safe helpers shared by the checker, the share action and the shared result page. */

export const SEVERITIES: { id: Severity; label: string }[] = [
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

/** Deterministic roast seed from the checked input (code or URL), so share shows the same roast. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

export function groupBySeverity(marks: Mark[]): { id: Severity; label: string; marks: Mark[] }[] {
  return SEVERITIES.map((s) => ({ ...s, marks: marks.filter((m) => m.severity === s.id) })).filter(
    (g) => g.marks.length,
  );
}

/** A short verdict for the score. */
export function scoreLabel(score: number): string {
  if (score >= 90) return 'Restrained and clear';
  if (score >= 75) return 'Close to great';
  if (score >= 60) return 'Decent, a few habits to break';
  if (score >= 40) return 'Noisy, plenty to remove';
  return 'Far from the standard';
}

const SEV = new Set<Severity>(['high', 'medium', 'low']);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Validate marks read from the database or sent by a client; drops anything malformed. */
export function cleanMarks(raw: unknown): Mark[] {
  if (!Array.isArray(raw)) return [];
  const out: Mark[] = [];
  for (const m of raw.slice(0, 80)) {
    if (!m || typeof m !== 'object') continue;
    const r = m as Record<string, unknown>;
    const severity = r.severity as Severity;
    const rule = str(r.rule, 60);
    const title = str(r.title, 200);
    if (!rule || !title || !SEV.has(severity)) continue;
    const learn = str(r.learn, 80);
    out.push({
      rule,
      severity,
      title,
      detail: str(r.detail, 600),
      fix: str(r.fix, 600),
      learn: /^[a-z0-9-]+\/[a-z0-9-]+$/.test(learn) ? learn : '',
      evidence: Array.isArray(r.evidence)
        ? r.evidence
            .slice(0, 6)
            .map((e) => str(e, 200))
            .filter(Boolean)
        : undefined,
    });
  }
  return out;
}

export function cleanRoast(raw: unknown): Roast | null {
  if (typeof raw !== 'string') return null;
  try {
    const r = JSON.parse(raw) as Record<string, unknown>;
    const headline = str(r.headline, 200);
    const lines = Array.isArray(r.lines) ? r.lines.map((l) => str(l, 300)).filter(Boolean) : [];
    const fixes = Array.isArray(r.fixes) ? r.fixes.map((l) => str(l, 600)) : [];
    return headline ? { headline, lines, fixes } : null;
  } catch {
    return null;
  }
}

/** Rebuild a TasteResult from stored columns. Per-rule sub-scores are not stored. */
export function storedResult(score: unknown, marks: unknown): TasteResult {
  const n = Math.round(Number(score));
  return {
    score: Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0,
    marks: cleanMarks(marks),
    rules: {},
  };
}

/** Where a mark's lesson lives: Mark.learn is a lesson key, else the rule id as a principle slug. */
export function markHref(m: Mark): string {
  return principleHref(m.learn || m.rule);
}

/** A taste option for the fix prompt picker, prepared on the server. */
export interface TasteChoice {
  id: string;
  name: string;
  /** Plain-text tokens for prompt.ts ("canvas #..., accent #..., ..."). */
  tokens: string;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
