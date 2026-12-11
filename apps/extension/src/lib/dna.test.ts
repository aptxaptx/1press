import { describe, expect, it } from 'vitest';
import { loadDna, readCard } from './dna';

const links = {
  api: 'https://1press.com/api/press/dna/a.com',
  card: 'https://1press.com/dna/a.com',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function script(responses: (Response | Error)[]) {
  const calls: string[] = [];
  const fetch = async (url: string) => {
    calls.push(url);
    const next = responses.shift();
    if (!next) throw new Error('no more responses');
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetch, calls };
}
const sleep = async () => {};

describe('readCard', () => {
  it('reads a card nested under card', () => {
    const card = readCard({
      status: 'done',
      card: {
        summary: 'Calm and exact.',
        score: 84,
        palette: [{ hex: '#5B45E0', label: 'Accent' }, '#fff', { hex: 'red' }],
        type: { head: { family: 'Fraunces', weights: [500] }, body: 'Inter', sizes: [14, 16, 0] },
        rhythm: { grid: 4, radius: 10, density: 'airy' },
        taste: { id: 'linear', label: 'Linear' },
      },
    });
    expect(card).toEqual({
      summary: 'Calm and exact.',
      score: 84,
      palette: [
        { hex: '#5b45e0', label: 'Accent' },
        { hex: '#fff', label: null },
      ],
      head: 'Fraunces 500',
      body: 'Inter',
      sizes: [14, 16],
      grid: 4,
      radius: '10px',
      density: 'airy',
      taste: 'Linear',
    });
  });

  it('reads fonts listed by role, as the web reader returns them', () => {
    const card = readCard({
      summary: 'x',
      type: {
        fonts: [
          { family: 'Söhne', role: 'body', weights: [] },
          { family: 'Tiempos', role: 'head', weights: [600] },
        ],
      },
    });
    expect(card?.head).toBe('Tiempos 600');
    expect(card?.body).toBe('Söhne');
  });

  it('returns null for a status-only body', () => {
    expect(readCard({ domain: 'a.com', status: 'done', fresh: true, error: null })).toBeNull();
    expect(readCard('nope')).toBeNull();
  });
});

describe('loadDna', () => {
  it('shows a ready card at once', async () => {
    const { fetch } = script([json(200, { status: 'done', card: { summary: 'Quiet.' } })]);
    const s = await loadDna(links, { fetch, sleep });
    expect(s.kind).toBe('ready');
  });

  it('queues a missing card through the card page, then polls', async () => {
    const { fetch, calls } = script([
      json(404, { error: 'not_found' }),
      new Response('<html></html>', { status: 200 }),
      json(200, { status: 'capturing' }),
      json(200, { status: 'done', fresh: true }),
    ]);
    const states: string[] = [];
    const s = await loadDna(links, { fetch, sleep, onUpdate: (u) => states.push(u.kind) });
    expect(calls).toEqual([links.api, links.card, links.api, links.api]);
    expect(states).toContain('reading');
    expect(s).toEqual({ kind: 'ready-link' });
  });

  it('reports busy when the queue is full', async () => {
    const { fetch } = script([json(404, {}), new Response(''), json(404, {})]);
    expect(await loadDna(links, { fetch, sleep })).toEqual({ kind: 'busy' });
  });

  it('passes on a failed capture message', async () => {
    const { fetch } = script([json(200, { status: 'failed', error: 'The site timed out.' })]);
    expect(await loadDna(links, { fetch, sleep })).toEqual({
      kind: 'failed',
      message: 'The site timed out.',
    });
  });

  it('handles rate limits, bad domains, network errors and slow reads', async () => {
    expect(await loadDna(links, { ...script([json(429, {})]), sleep })).toEqual({ kind: 'busy' });
    expect(await loadDna(links, { ...script([json(400, {})]), sleep })).toEqual({
      kind: 'unsupported',
    });
    expect(await loadDna(links, { ...script([new TypeError('x')]), sleep })).toEqual({
      kind: 'offline',
    });
    const slow = script([json(200, { status: 'queued' }), json(200, { status: 'queued' })]);
    expect(await loadDna(links, { ...slow, sleep, maxPolls: 2 })).toEqual({ kind: 'slow' });
  });
});
