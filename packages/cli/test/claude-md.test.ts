import { describe, expect, it } from 'vitest';
import { END, START, upsertSection } from '../src/claude-md.js';

describe('upsertSection', () => {
  it('creates a file with only the section when there is none', () => {
    const r = upsertSection(null, '## Design system\n');
    expect(r.action).toBe('created');
    expect(r.content).toBe(`${START}\n## Design system\n${END}\n`);
  });

  it('appends after existing content without touching it', () => {
    const mine = '# My project\n\nUse pnpm.\n\n\n';
    const r = upsertSection(mine, 'A');
    expect(r.action).toBe('added');
    expect(r.content).toBe(`# My project\n\nUse pnpm.\n\n${START}\nA\n${END}\n`);
  });

  it('replaces only what is between the markers', () => {
    const file = `# Top\n\n${START}\nold\n${END}\n\n## Bottom\nkeep me\n`;
    const r = upsertSection(file, 'new');
    expect(r.action).toBe('replaced');
    expect(r.content).toBe(`# Top\n\n${START}\nnew\n${END}\n\n## Bottom\nkeep me\n`);
  });

  it('is idempotent', () => {
    const once = upsertSection('# Notes\n', 'S').content;
    const twice = upsertSection(once, 'S');
    expect(twice.action).toBe('unchanged');
    expect(twice.content).toBe(once);
  });

  it('appends when only a start marker exists, leaving the stray marker alone', () => {
    const file = `# Notes\n${START}\nhalf\n`;
    const r = upsertSection(file, 'S');
    expect(r.action).toBe('added');
    expect(r.content.startsWith(file.trimEnd())).toBe(true);
    expect(r.content.endsWith(`${START}\nS\n${END}\n`)).toBe(true);
  });
});
