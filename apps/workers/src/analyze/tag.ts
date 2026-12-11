/**
 * Screen tagging entry point: Claude when ANTHROPIC_API_KEY is set, else the heuristic tagger
 * (D-08). Low-confidence tags are routed to curators (section 19).
 */
import { isLive } from '../config';
import type { ScreenTags } from '../types';
import type { AiUsage } from './cost';
import { claudeTags, type ClaudeClient, type ClaudeTagInput } from './tagger-claude';
import { heuristicTags } from './tagger-heuristic';

export const CURATOR_CONFIDENCE = 0.6;

export interface TagScreenOptions {
  /** Force a tagger; default is Claude when the Anthropic key is present. */
  live?: boolean;
  client?: ClaudeClient;
}

export interface TagScreenResult {
  tags: ScreenTags;
  usage: AiUsage | null;
  fallbackReason?: string;
}

export async function tagScreen(
  input: ClaudeTagInput,
  opts: TagScreenOptions = {},
): Promise<TagScreenResult> {
  const live = opts.live ?? isLive('anthropic');
  if (!live) return { tags: heuristicTags(input), usage: null };
  return opts.client ? claudeTags(input, opts.client) : claudeTags(input);
}

export function needsCurator(tags: Pick<ScreenTags, 'confidence'>): boolean {
  return tags.confidence < CURATOR_CONFIDENCE;
}
