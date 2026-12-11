import { describe, expect, it } from 'vitest';
import { dnaCard, type DnaRow } from '../lib/press/dna';

const row = (over: Partial<DnaRow> = {}): DnaRow => ({
  domain: 'stripe.com',
  status: 'done',
  error: null,
  palette: [{ hex: '#635bff', label: 'accent', share: 0.1 }],
  type: { body: { family: 'Sohne', weights: [400] }, sizes: [16], weights: [400] },
  rhythm: { grid: 4, radius: '6px', density: 'airy', gap: 24 },
  summary: 'Calm and exact.',
  score: 88,
  taste_id: 'stripe',
  image_url: null,
  captured_at: new Date('2026-12-01T00:00:00Z'),
  updated_at: new Date('2026-12-01T00:00:00Z'),
  ...over,
});

describe('dnaCard', () => {
  it('is null before the first capture', () => {
    expect(dnaCard(row({ captured_at: null, status: 'queued' }), () => 'x')).toBeNull();
  });
  it('carries summary, score, palette, type, rhythm and the nearest taste', () => {
    const c = dnaCard(row(), (id) => (id === 'stripe' ? 'Stripe-inspired' : undefined))!;
    expect(c.summary).toBe('Calm and exact.');
    expect(c.score).toBe(88);
    expect(c.palette[0]!.hex).toBe('#635bff');
    expect(c.type.fonts[0]!.family).toBe('Sohne');
    expect(c.rhythm.grid).toBe(4);
    expect(c.taste).toEqual({ id: 'stripe', label: 'Stripe-inspired' });
    expect(c.captured_at).toBe('2026-12-01T00:00:00.000Z');
  });
  it('drops an unknown taste and tolerates junk jsonb', () => {
    const c = dnaCard(
      row({ taste_id: 'gone', palette: 'junk', type: null, rhythm: 3 }),
      () => undefined,
    )!;
    expect(c.taste).toBeNull();
    expect(c.palette).toEqual([]);
    expect(c.type.fonts).toEqual([]);
  });
});
