import { describe, expect, it } from 'vitest';
import {
  isMediaPath,
  nearestFrame,
  parseFrames,
  parseStamp,
  parseStep,
  phaseOf,
} from '../lib/timemachine/parse';

describe('time machine parsing', () => {
  it('reads frame timestamps', () => {
    expect(parseStamp('20261211T102201Z.png')).toBe(Date.UTC(2026, 11, 11, 10, 22, 1));
    expect(parseStamp('nope.png')).toBeNull();
  });

  it('maps tasks to phases', () => {
    expect(phaseOf('P1-33')).toBe(1);
    expect(phaseOf('P10-02')).toBe(10);
    expect(phaseOf('F-01')).toBe(11);
    expect(phaseOf(null)).toBeNull();
  });

  it('parses index.txt, joins notes, sorts and inherits the next task', () => {
    const index = [
      'timemachine/frames/20261211T102424Z.png http://localhost:3000/library',
      'timemachine/frames/20261211T102201Z.png http://localhost:3000',
      '',
      'garbage line',
      'timemachine/frames/20261211T102820Z.png http://localhost:3000/p/x?y=1',
      'timemachine/frames/20261211T102820Z.png http://localhost:3000/p/x',
    ].join('\n');
    const frames = parseFrames(index, {
      '20261211T102424Z.png': { task: 'P1-25', commit: 'abc1234', note: 'Library grid' },
    });
    expect(frames.map((f) => f.file)).toEqual([
      '20261211T102201Z.png',
      '20261211T102424Z.png',
      '20261211T102820Z.png',
    ]);
    expect(frames.map((f) => f.path)).toEqual(['/', '/library', '/p/x']);
    expect(frames[0]!.task).toBe('P1-25');
    expect(frames[0]!.phase).toBe(1);
    expect(frames[1]!.note).toBe('Library grid');
    expect(frames[2]!.task).toBeNull();
  });

  it('parses step folders', () => {
    const step = parseStep(
      '20261211T184137Z-P1-33',
      { recorded_at: '2026-12-11T18:41:37.639Z', commit: '53163b7', task: 'P1-33', summary: 'S' },
      ['meta.json', 'home-1440.webp', 'home-390.webp', 'about-1440.webp', 'x.txt'],
    );
    expect(step).toMatchObject({
      task: 'P1-33',
      phase: 1,
      commit: '53163b7',
      pages: ['home', 'about'],
    });
    expect(parseStep('frames', {}, [])).toBeNull();
  });

  it('finds the nearest frame by time', () => {
    const f = [10, 20, 30].map((at) => ({ at }) as never);
    expect(nearestFrame(f, 0)).toBe(0);
    expect(nearestFrame(f, 24)).toBe(1);
    expect(nearestFrame(f, 26)).toBe(2);
    expect(nearestFrame(f, 99)).toBe(2);
    expect(nearestFrame([], 5)).toBe(-1);
  });

  it('allows only frame and step images as media', () => {
    expect(isMediaPath(['frames', '20261211T102201Z.png'])).toBe(true);
    expect(isMediaPath(['20261211T184137Z-P1-33', 'home-1440.webp'])).toBe(true);
    expect(isMediaPath(['frames', '..'])).toBe(false);
    expect(isMediaPath(['..', 'secret.png'])).toBe(false);
    expect(isMediaPath(['frames', 'index.txt'])).toBe(false);
    expect(isMediaPath(['frames'])).toBe(false);
    expect(isMediaPath(['20261211T184137Z-P1-33', 'meta.json'])).toBe(false);
  });
});
