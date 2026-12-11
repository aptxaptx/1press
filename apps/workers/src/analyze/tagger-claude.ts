/**
 * Claude tagger (cheap model, D-10). Sends the first-screen screenshot plus headings and a slice
 * of the visible text; asks for strict JSON constrained to the vocabulary via structured outputs
 * (forced tool_choice is not available on current models). The answer is validated against the
 * vocabulary; unknown slugs map to the nearest one or are dropped. Any failure falls back to the
 * heuristic tagger, so tagging never blocks the pipeline.
 */
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config';
import type { ScreenTags } from '../types';
import { toAiUsage, type AiUsage } from './cost';
import { heuristicTags, deriveAppName, type TagInput } from './tagger-heuristic';
import { SCREEN_TYPE_SLUGS, STYLE_SLUGS, UI_ELEMENT_SLUGS, nearestSlug } from './vocab';

/** The one method we use; tests inject a fake with this shape. */
export interface ClaudeClient {
  messages: {
    create(body: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message>;
  };
}

export interface ClaudeTagInput extends TagInput {
  /** First-screen screenshot (WebP, PNG or JPEG bytes). Optional: text-only tagging works too. */
  screenshot?: Buffer;
}

export interface ClaudeTagResult {
  tags: ScreenTags;
  /** Model usage and cost; null when the call never returned (fallback without spend). */
  usage: AiUsage | null;
  /** Error message when the result came from the heuristic fallback. */
  fallbackReason?: string;
}

const TEXT_LIMIT = 4000;

export const TAG_SCHEMA = {
  type: 'object',
  properties: {
    screenType: { type: 'string', enum: [...SCREEN_TYPE_SLUGS] },
    uiElements: { type: 'array', items: { type: 'string', enum: [...UI_ELEMENT_SLUGS] } },
    styles: { type: 'array', items: { type: 'string', enum: [...STYLE_SLUGS] } },
    title: { type: 'string' },
    altText: { type: 'string' },
    summary: { type: 'string' },
    confidence: { type: 'number' },
  },
  required: ['screenType', 'uiElements', 'styles', 'title', 'altText', 'summary', 'confidence'],
  additionalProperties: false,
} as const;

const SYSTEM = `You tag screenshots of real web and app screens for 1press, a library of great UI.
Return JSON only, matching the schema. Use only the allowed slugs.
- screenType: the one slug that best describes the whole screen.
- uiElements: the visible UI elements, most distinctive first, at most 8. Leave out elements you cannot see.
- styles: up to 3 visual style slugs that clearly apply.
- title: "<App> <screen type> page", e.g. "Linear pricing page".
- altText: one descriptive line for screen readers, e.g. "Linear settings page with sidebar navigation and toggle list". No "screenshot of".
- summary: one plain sentence on what the screen shows and how it is laid out. No praise, no hype words, no emoji.
- confidence: 0 to 1, how sure you are of screenType.`;

function mediaType(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp';
  if (buf.length >= 6 && buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return null;
}

export function buildTagRequest(input: ClaudeTagInput): Anthropic.MessageCreateParamsNonStreaming {
  const app = input.appName?.trim() || deriveAppName(input.url, input.title);
  const headings = input.sample.headings
    .slice(0, 30)
    .map((h) => `h${h.level}: ${h.text.slice(0, 120)}`)
    .join('\n');
  const text = input.sample.text.replace(/\s+/g, ' ').slice(0, TEXT_LIMIT);
  const content: Anthropic.ContentBlockParam[] = [];
  const mt = input.screenshot ? mediaType(input.screenshot) : null;
  if (input.screenshot && mt) {
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: mt, data: input.screenshot.toString('base64') },
    });
  }
  content.push({
    type: 'text',
    text: [
      `App: ${app}`,
      `URL: ${input.url}`,
      `Page title: ${input.title}`,
      `Viewport: ${input.sample.viewport.width}x${input.sample.viewport.height}, ${input.sample.theme} theme`,
      `Headings:\n${headings || '(none)'}`,
      `Visible text (truncated):\n${text || '(none)'}`,
    ].join('\n\n'),
  });
  return {
    model: config.models.tag,
    max_tokens: 2048,
    system: SYSTEM,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: TAG_SCHEMA } },
    messages: [{ role: 'user', content }],
  };
}

const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

function slugList(kind: 'ui_element' | 'style', v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string') continue;
    const s = nearestSlug(kind, x);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/** Validate a model answer against the vocabulary; `fallback` fills anything missing. */
export function validateTags(raw: unknown, fallback: ScreenTags): ScreenTags {
  if (!raw || typeof raw !== 'object') throw new Error('tag response is not an object');
  const o = raw as Record<string, unknown>;
  const typeRaw = str(o.screenType);
  const screenType = typeRaw ? nearestSlug('screen_type', typeRaw) : null;
  if (!screenType) throw new Error(`unknown screen type "${typeRaw}"`);
  const conf =
    typeof o.confidence === 'number' && Number.isFinite(o.confidence) ? o.confidence : 0.5;
  // A mapped (not exact) screen type is less certain than the model claimed.
  const penalty = screenType === typeRaw ? 0 : 0.15;
  return {
    screenType,
    uiElements: slugList('ui_element', o.uiElements, 8),
    styles: slugList('style', o.styles, 3),
    title: str(o.title).slice(0, 120) || fallback.title,
    altText: str(o.altText).slice(0, 250) || fallback.altText,
    summary: str(o.summary).slice(0, 400) || fallback.summary,
    confidence: Math.round(Math.min(1, Math.max(0, conf - penalty)) * 100) / 100,
    tagger: 'claude',
  };
}

let defaultClient: ClaudeClient | null = null;
function getClient(): ClaudeClient {
  defaultClient ??= new Anthropic({ apiKey: config.anthropicKey, maxRetries: 2, timeout: 60_000 });
  return defaultClient;
}

/** Tag with Claude; on any error returns heuristic tags with the reason. */
export async function claudeTags(
  input: ClaudeTagInput,
  client: ClaudeClient = getClient(),
): Promise<ClaudeTagResult> {
  const fallback = heuristicTags(input);
  let usage: AiUsage | null = null;
  try {
    const req = buildTagRequest(input);
    const res = await client.messages.create(req);
    usage = toAiUsage(req.model, res.usage);
    if (res.stop_reason === 'refusal') throw new Error('model refused');
    if (res.stop_reason === 'max_tokens') throw new Error('response cut off at max_tokens');
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');
    const tags = validateTags(JSON.parse(text), fallback);
    return { tags, usage };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { tags: fallback, usage, fallbackReason: reason };
  }
}
