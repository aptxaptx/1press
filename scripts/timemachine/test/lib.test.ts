import { describe, expect, it } from 'vitest';
import {
  buildMeta,
  framesFromIndex,
  mergeNotes,
  pageName,
  pagesToShoot,
  phaseOf,
  routesFromFiles,
  stamp,
  stepDirName,
} from '../lib';

const at = new Date('2026-12-11T13:16:51.123Z');

describe('time machine helpers', () => {
  it('stamps like run.sh frames', () => {
    expect(stamp(at)).toBe('20261211T131651Z');
    expect(stepDirName(at, 'P1-03')).toBe('20261211T131651Z-P1-03');
    expect(() => stepDirName(at, '  ')).toThrow();
  });

  it('reads the phase from a task id', () => {
    expect(phaseOf('P1-03')).toBe(1);
    expect(phaseOf('P10-02')).toBe(10);
    expect(phaseOf('F-01')).toBeNull();
  });

  it('names pages safely', () => {
    expect(pageName('/')).toBe('home');
    expect(pageName('/a/linear')).toBe('a_linear');
    expect(pageName('/library?q=dark')).toBe('library');
  });

  it('dedupes key and changed pages', () => {
    expect(pagesToShoot(['/', '/library'], ['/library', '/about', ''])).toEqual(['/', '/library', '/about']);
  });

  it('maps changed page files to static routes only', () => {
    expect(
      routesFromFiles([
        'apps/web/app/page.tsx',
        'apps/web/app/about/page.tsx',
        'apps/web/app/(info)/terms/page.tsx',
        'apps/web/app/p/[slug]/page.tsx',
        'apps/web/app/about/page.module.css',
      ]),
    ).toEqual(['/', '/about', '/terms']);
  });

  it('builds a complete meta.json', () => {
    const meta = buildMeta({
      taskId: 'P1-03',
      summary: ' Recorder lands. ',
      commit: 'abc123',
      files: ['b.ts', 'a.ts', 'a.ts'],
      shots: [{ page: '/', width: 1440, file: 'home-1440.webp' }],
      skipped: [{ page: '/press', reason: 'HTTP 404' }],
      recordedAt: at,
    });
    expect(meta).toEqual({
      version: 1,
      recorded_at: at.toISOString(),
      commit: 'abc123',
      phase: 1,
      task: 'P1-03',
      summary: 'Recorder lands.',
      files_touched: ['a.ts', 'b.ts'],
      screenshots: [{ page: '/', width: 1440, file: 'home-1440.webp' }],
      skipped: [{ page: '/press', reason: 'HTTP 404' }],
      tests: null,
      lighthouse: null,
      taste_score: null,
      preview_url: null,
    });
    expect(() => buildMeta({ ...meta, taskId: 'x', summary: ' ', files: [], shots: [], skipped: [], recordedAt: at })).toThrow();
  });

  it('merges frame notes without overwriting earlier captions', () => {
    const index = 'timemachine/frames/a.png http://x/\n\ntimemachine/frames/b.png http://x/lib\n';
    const frames = framesFromIndex(index);
    expect(frames).toEqual(['a.png', 'b.png']);
    const first = { commit: 'c1', task: 'P1-02', note: 'one' };
    const second = { commit: 'c2', task: 'P1-03', note: 'two' };
    const notes = mergeNotes({ 'a.png': first }, frames, second);
    expect(notes).toEqual({ 'a.png': first, 'b.png': second });
  });
});
