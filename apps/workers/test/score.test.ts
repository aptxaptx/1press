import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { scoreSample, type PageSample, type TasteResult } from '@1press/taste';
import type { ClaudeClient } from '../src/analyze/tagger-claude';
import {
  heuristicRubric,
  routeScreen,
  rubricAvg,
  rubricFor,
  scorePage,
  RUBRIC_KEYS,
  SCORE_ROUTES,
  type Rubric,
} from '../src/score';

const all = (v: number) => Object.fromEntries(RUBRIC_KEYS.map((k) => [k, v])) as Rubric;
const taste = (score: number, rules: Record<string, number> = {}): TasteResult => ({
  score,
  marks: [],
  rules,
});

describe('routeScreen thresholds', () => {
  it('keeps low scores as reference only, whatever the rubric', () => {
    expect(routeScreen(SCORE_ROUTES.referenceBelow - 1, all(5))).toBe('reference');
    expect(routeScreen(SCORE_ROUTES.referenceBelow, null)).toBe('library');
  });
  it('sends strong pages with a rubric of 4 or more to curators', () => {
    expect(routeScreen(SCORE_ROUTES.candidateMinScore, all(4))).toBe('candidate');
    expect(routeScreen(SCORE_ROUTES.candidateMinScore - 1, all(5))).toBe('library');
    expect(routeScreen(95, { ...all(4), originality: 3 })).toBe('library');
    expect(routeScreen(95, null)).toBe('library');
  });
});

describe('heuristicRubric', () => {
  it('maps rule scores to 1..5 and never rates originality above 3', () => {
    const perfect = heuristicRubric(
      taste(
        100,
        Object.fromEntries(
          [
            'hierarchy',
            'primary-actions',
            'alignment',
            'spacing-grid',
            'type-scale',
            'typefaces',
            'weights',
            'color-count',
            'contrast',
            'hype-copy',
            'emoji-icons',
            'eyebrow-labels',
            'focus',
            'touch-targets',
            'radius',
            'shadows',
            'effects',
            'ai-default-look',
          ].map((r) => [r, 1]),
        ),
      ),
    );
    expect(perfect).toEqual({ ...all(5), originality: 3 });
    expect(rubricAvg(perfect)).toBe(4.71);
    const weak = heuristicRubric(taste(30, { contrast: 0, 'color-count': 0, hierarchy: 0.5 }));
    expect(weak.color).toBe(1);
    expect(weak.hierarchy).toBe(3);
    expect(weak.copy).toBe(3); // no data: neutral 0.6
  });
});

function fake(answer: unknown, stop: Anthropic.Message['stop_reason'] = 'end_turn') {
  const calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: ClaudeClient = {
    messages: {
      async create(body) {
        calls.push(body);
        return {
          id: 'm',
          type: 'message',
          role: 'assistant',
          model: body.model,
          stop_reason: stop,
          stop_sequence: null,
          content: [
            {
              type: 'text',
              text: typeof answer === 'string' ? answer : JSON.stringify(answer),
              citations: null,
            },
          ],
          usage: { input_tokens: 2000, output_tokens: 100 },
        } as unknown as Anthropic.Message;
      },
    },
  };
  return { client, calls };
}

const shot = Buffer.from('RIFF0000WEBPVP8 ', 'ascii');

describe('rubricFor', () => {
  it('uses the review model with structured output for strong pages', async () => {
    const { client, calls } = fake({
      ...all(4),
      originality: 5,
      note: 'Clear plan columns; dense footer.',
    });
    const r = await rubricFor(
      { taste: taste(90), screenshot: shot, appName: 'Acme', url: 'https://acme.test' },
      { client },
    );
    expect(r.model).toBe('claude-opus-5-5');
    expect(r.rubric.originality).toBe(5);
    expect(r.note).toBe('Clear plan columns; dense footer.');
    expect(r.usage?.costCents).toBeGreaterThan(0);
    expect(calls[0]!.output_config?.format).toMatchObject({ type: 'json_schema' });
  });
  it('skips the model below the candidate score or without a screenshot', async () => {
    const { client, calls } = fake(all(5));
    expect(
      (await rubricFor({ taste: taste(70), screenshot: shot, appName: 'A', url: 'u' }, { client }))
        .model,
    ).toBe('heuristic');
    expect(
      (await rubricFor({ taste: taste(90), screenshot: null, appName: 'A', url: 'u' }, { client }))
        .model,
    ).toBe('heuristic');
    expect(calls).toHaveLength(0);
  });
  it('falls back to the estimate on bad answers and refusals', async () => {
    const bad = await rubricFor(
      { taste: taste(90), screenshot: shot, appName: 'A', url: 'u' },
      { client: fake({ ...all(4), craft: 9, note: '' }).client },
    );
    expect(bad).toMatchObject({ model: 'heuristic', fallbackReason: 'bad craft: 9' });
    const refused = await rubricFor(
      { taste: taste(90), screenshot: shot, appName: 'A', url: 'u' },
      { client: fake('', 'refusal').client },
    );
    expect(refused.fallbackReason).toBe('model refused');
  });
});

describe('scorePage', () => {
  it('delegates to the shared scoreSample engine (P1-12)', () => {
    const sample = {
      url: 'https://x.test',
      title: 'x',
      viewport: { width: 1440, height: 900 },
      theme: 'light',
      elements: [],
      headings: [],
      text: 'Plan your work',
      focusVisible: null,
      rootVars: {},
    } as PageSample;
    expect(scorePage(sample)).toEqual(scoreSample(sample));
  });
});
