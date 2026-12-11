import { describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import {
  buildTagRequest,
  claudeTags,
  validateTags,
  type ClaudeClient,
} from '../src/analyze/tagger-claude';
import { heuristicTags } from '../src/analyze/tagger-heuristic';
import { tagScreen } from '../src/analyze/tag';
import { config } from '../src/config';
import { pricingSample } from './fixtures/analyze-samples';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const sample = pricingSample();
const input = { url: sample.url, title: sample.title, sample, screenshot: PNG, appName: 'Acme' };

function message(
  text: string,
  stop: Anthropic.Message['stop_reason'] = 'end_turn',
): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: config.models.tag,
    content: [{ type: 'text', text, citations: null }],
    stop_reason: stop,
    stop_sequence: null,
    usage: {
      input_tokens: 2000,
      output_tokens: 200,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
  } as unknown as Anthropic.Message;
}

function fake(
  respond: (
    body: Anthropic.MessageCreateParamsNonStreaming,
  ) => Anthropic.Message | Promise<Anthropic.Message>,
) {
  const calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: ClaudeClient = {
    messages: {
      create: async (body) => {
        calls.push(body);
        return respond(body);
      },
    },
  };
  return { client, calls };
}

const good = {
  screenType: 'pricing',
  uiElements: ['pricing-table', 'billing-toggle', 'plan-card', 'faq'],
  styles: ['minimal', 'serif'],
  title: 'Acme pricing page',
  altText: 'Acme pricing page with three plan cards and a monthly or yearly toggle',
  summary:
    'Three plan cards sit under a serif headline, with a billing toggle above and an FAQ below.',
  confidence: 0.92,
};

describe('claude tagger', () => {
  it('builds a request with the screenshot, structured output schema and cheap model', () => {
    const req = buildTagRequest(input);
    expect(req.model).toBe('claude-haiku-5-5');
    const content = req.messages[0]?.content;
    expect(Array.isArray(content)).toBe(true);
    const blocks = content as Anthropic.ContentBlockParam[];
    expect(blocks[0]).toMatchObject({
      type: 'image',
      source: { type: 'base64', media_type: 'image/png' },
    });
    expect(blocks[1]).toMatchObject({ type: 'text' });
    expect(req.output_config?.format?.type).toBe('json_schema');
  });

  it('accepts valid JSON and records cost', async () => {
    const { client, calls } = fake(() => message(JSON.stringify(good)));
    const r = await claudeTags(input, client);
    expect(calls).toHaveLength(1);
    expect(r.fallbackReason).toBeUndefined();
    expect(r.tags).toEqual({ ...good, tagger: 'claude' });
    expect(r.usage?.model).toBe('claude-haiku-5-5');
    // 2000 in at $0.10/M + 200 out at $0.50/M = $0.0003 = 0.03 cents
    expect(r.usage?.costCents).toBeCloseTo(0.03, 5);
  });

  it('maps near slugs, drops unknown ones and lowers confidence for a mapped type', async () => {
    const { client } = fake(() =>
      message(
        JSON.stringify({
          ...good,
          screenType: 'Plans',
          uiElements: ['Pricing Table', 'hyperdrive', 'navigation', 'navbar'],
          styles: ['clean', 'vaporwave'],
        }),
      ),
    );
    const r = await claudeTags(input, client);
    expect(r.tags.tagger).toBe('claude');
    expect(r.tags.screenType).toBe('pricing');
    expect(r.tags.uiElements).toEqual(['pricing-table', 'navbar']);
    expect(r.tags.styles).toEqual(['minimal']);
    expect(r.tags.confidence).toBeCloseTo(0.77);
  });

  it('falls back to the heuristic tagger on invalid JSON, unknown type, refusal and errors', async () => {
    const expected = heuristicTags(input);
    const cases: ClaudeClient[] = [
      fake(() => message('not json')).client,
      fake(() => message(JSON.stringify({ ...good, screenType: 'zzzzzzzz' }))).client,
      fake(() => message('', 'refusal')).client,
      fake(() => {
        throw new Error('network down');
      }).client,
    ];
    for (const c of cases) {
      const r = await claudeTags(input, c);
      expect(r.tags).toEqual(expected);
      expect(r.tags.tagger).toBe('heuristic');
      expect(r.fallbackReason).toBeTruthy();
    }
    // Spend is still recorded when the model answered.
    expect((await claudeTags(input, cases[0] as ClaudeClient)).usage?.costCents).toBeGreaterThan(0);
    expect((await claudeTags(input, cases[3] as ClaudeClient)).usage).toBeNull();
  });

  it('fills missing copy from the heuristic tags', () => {
    const fb = heuristicTags(input);
    const t = validateTags(
      {
        screenType: 'pricing',
        uiElements: [],
        styles: [],
        title: '',
        altText: '  ',
        summary: '',
        confidence: 2,
      },
      fb,
    );
    expect(t.title).toBe(fb.title);
    expect(t.altText).toBe(fb.altText);
    expect(t.confidence).toBe(1);
  });

  it('tagScreen uses Claude when live', async () => {
    const { client } = fake(() => message(JSON.stringify(good)));
    const r = await tagScreen(input, { live: true, client });
    expect(r.tags.tagger).toBe('claude');
  });
});
