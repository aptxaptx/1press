import Anthropic from '@anthropic-ai/sdk';
import { scoreSample, type PageSample, type TasteResult } from '@1press/taste';
import { toAiUsage, type AiUsage } from '../analyze/cost';
import type { ClaudeClient } from '../analyze/tagger-claude';
import { config, isLive } from '../config';

/**
 * Score stage (section 21 step 5, P4-06). Every screen gets the taste checker score from the
 * shared rules (@1press/taste). The desktop render of each page also gets a curator-rubric score:
 * from the review model when a key exists and the page already scores well, otherwise an estimate
 * from the rule scores. Low scores stay reference only; strong ones are routed to curators.
 */

export function scorePage(sample: PageSample): TasteResult {
  return scoreSample(sample);
}

export const RUBRIC_KEYS = [
  'hierarchy',
  'composition',
  'typography',
  'color',
  'copy',
  'craft',
  'originality',
] as const;
export type Rubric = Record<(typeof RUBRIC_KEYS)[number], number>;

export const rubricAvg = (r: Rubric) =>
  Math.round((RUBRIC_KEYS.reduce((a, k) => a + r[k], 0) / RUBRIC_KEYS.length) * 100) / 100;

/** Thresholds (D-engine-17). */
export const SCORE_ROUTES = {
  /** Under this taste score a screen is reference only: searchable, never featured. */
  referenceBelow: 60,
  /** At or above this taste score a page is worth the review model and may become a candidate. */
  candidateMinScore: 75,
  candidateMinRubric: 4,
} as const;

export type ScoreRoute = 'reference' | 'library' | 'candidate';

export function routeScreen(tasteScore: number, rubric: Rubric | null): ScoreRoute {
  if (tasteScore < SCORE_ROUTES.referenceBelow) return 'reference';
  if (
    rubric &&
    tasteScore >= SCORE_ROUTES.candidateMinScore &&
    rubricAvg(rubric) >= SCORE_ROUTES.candidateMinRubric
  )
    return 'candidate';
  return 'library';
}

const RUBRIC_RULES: Record<keyof Rubric, string[]> = {
  hierarchy: ['hierarchy', 'primary-actions'],
  composition: ['alignment', 'spacing-grid'],
  typography: ['type-scale', 'typefaces', 'weights'],
  color: ['color-count', 'contrast'],
  copy: ['hype-copy', 'emoji-icons', 'eyebrow-labels'],
  craft: ['focus', 'touch-targets', 'radius', 'shadows', 'effects'],
  originality: ['ai-default-look'],
};

/**
 * Rubric estimate from rule sub-scores (0..1 to 1..5). Rules cannot judge originality, so the
 * estimate never gives it more than 3; only a model or a curator can.
 */
export function heuristicRubric(result: TasteResult): Rubric {
  const out = {} as Rubric;
  for (const k of RUBRIC_KEYS) {
    const vals = RUBRIC_RULES[k]
      .map((r) => result.rules[r])
      .filter((v): v is number => typeof v === 'number');
    const v = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0.6;
    out[k] = Math.min(k === 'originality' ? 3 : 5, Math.max(1, 1 + Math.round(v * 4)));
  }
  return out;
}

export const RUBRIC_SCHEMA = {
  type: 'object',
  properties: {
    ...Object.fromEntries(RUBRIC_KEYS.map((k) => [k, { type: 'integer', enum: [1, 2, 3, 4, 5] }])),
    note: { type: 'string' },
  },
  required: [...RUBRIC_KEYS, 'note'],
  additionalProperties: false,
} as const;

const SYSTEM = `You are a demanding senior product designer scoring a real screen for 1press, a curated library of great UI.
Score each criterion from 1 to 5 against the 1press taste standard: one primary action and clear hierarchy through size and contrast; restraint (about 4 type sizes, 2 weights, 1 accent, a 4px grid); real content without hype copy, decorative gradients or emoji icons; accessible contrast and targets.
- hierarchy: is the most important thing seen first, and is there one primary action?
- composition: grid, alignment, spacing rhythm, use of space.
- typography: scale, pairing, line length, weights.
- color: restraint, accent use, contrast.
- copy: plain, specific, useful words.
- craft: detail, consistency, states, polish.
- originality: a distinct point of view, not the default template look.
5 is reference quality that a design lead would show their team; 3 is competent; 1 is broken. Most screens are 3. Be strict.
note: one plain sentence naming the strongest and weakest point. No hype words, no emoji.
Return JSON only, matching the schema.`;

export interface RubricResult {
  rubric: Rubric;
  model: 'heuristic' | string;
  note: string | null;
  usage: AiUsage | null;
  fallbackReason?: string;
}

let defaultClient: ClaudeClient | null = null;
function getClient(): ClaudeClient {
  defaultClient ??= new Anthropic({ apiKey: config.anthropicKey, maxRetries: 2, timeout: 120_000 });
  return defaultClient;
}

/**
 * Rubric for one page. The review model runs only with a key, a screenshot and a taste score at
 * or above the candidate threshold (strong models only where quality is visible, section 33).
 */
export async function rubricFor(
  input: { taste: TasteResult; screenshot?: Buffer | null; appName: string; url: string },
  opts: { client?: ClaudeClient; useModel?: boolean } = {},
): Promise<RubricResult> {
  const estimate = heuristicRubric(input.taste);
  const useModel = opts.useModel ?? (isLive('anthropic') || !!opts.client);
  if (!useModel || !input.screenshot || input.taste.score < SCORE_ROUTES.candidateMinScore)
    return { rubric: estimate, model: 'heuristic', note: null, usage: null };
  const client = opts.client ?? getClient();
  let usage: AiUsage | null = null;
  try {
    const req: Anthropic.MessageCreateParamsNonStreaming = {
      model: config.models.review,
      max_tokens: 2048,
      system: SYSTEM,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: RUBRIC_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/webp',
                data: input.screenshot.toString('base64'),
              },
            },
            {
              type: 'text',
              text: `${input.appName}, ${input.url}. Rule-based taste score ${input.taste.score}/100. Marks: ${
                input.taste.marks.map((m) => m.title).join('; ') || 'none'
              }.`,
            },
          ],
        },
      ],
    };
    const res = await client.messages.create(req);
    usage = toAiUsage(req.model, res.usage);
    if (res.stop_reason === 'refusal') throw new Error('model refused');
    if (res.stop_reason === 'max_tokens') throw new Error('response cut off at max_tokens');
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');
    const raw = JSON.parse(text) as Record<string, unknown>;
    const rubric = {} as Rubric;
    for (const k of RUBRIC_KEYS) {
      const v = raw[k];
      if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 5)
        throw new Error(`bad ${k}: ${String(v)}`);
      rubric[k] = v as number;
    }
    return {
      rubric,
      model: req.model,
      note: typeof raw.note === 'string' ? raw.note.trim() : null,
      usage,
    };
  } catch (e) {
    return {
      rubric: estimate,
      model: 'heuristic',
      note: null,
      usage,
      fallbackReason: e instanceof Error ? e.message : String(e),
    };
  }
}
