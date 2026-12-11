import { describe, expect, it } from 'vitest';
import { loadLessons } from '../src/learn/load';
import { GLOSSARY, findTerm } from '../src/learn/glossary';
import {
  TRACKS,
  lessonJsonLd,
  lessonsByTrack,
  lintLesson,
  readingMinutes,
  wordCount,
} from '../src/learn/lessons';
import { DRILLS } from '../src/learn/drills';

const lessons = loadLessons();

const REQUIRED_KEYS = [
  'foundations/visual-hierarchy',
  'foundations/grids',
  'foundations/typography',
  'foundations/color',
  'foundations/spacing',
  'principles/gestalt',
  'principles/laws-of-ux',
  'interaction/states',
  'interaction/feedback',
  'platforms/accessibility',
  'ai-era/ai-default-look',
  'history/swiss-style',
];

describe('lesson content lint', () => {
  it('loads lessons from the content folder', () => {
    expect(lessons.length).toBeGreaterThanOrEqual(17);
  });

  for (const lesson of lessons) {
    it(`${lesson.key} passes lint (${wordCount(lesson)} words)`, () => {
      expect(lintLesson(lesson)).toEqual([]);
    });
  }

  it('has unique keys and principles', () => {
    const keys = lessons.map((l) => l.key);
    expect(new Set(keys).size).toBe(keys.length);
    const principles = lessons.map((l) => l.principle);
    expect(new Set(principles).size).toBe(principles.length);
  });

  it('has every required lesson key', () => {
    const keys = new Set(lessons.map((l) => l.key));
    for (const k of REQUIRED_KEYS) expect(keys, k).toContain(k);
  });

  it('has at least 2 lessons per track and 5 in foundations, with positions 1..n', () => {
    for (const { track, lessons: ls } of lessonsByTrack(lessons)) {
      expect(ls.length, track.slug).toBeGreaterThanOrEqual(2);
      expect(ls.map((l) => l.position)).toEqual(ls.map((_, i) => i + 1));
    }
    const foundations = lessons.filter((l) => l.track === 'foundations').map((l) => l.slug);
    expect(foundations).toEqual(['visual-hierarchy', 'grids', 'typography', 'color', 'spacing']);
    expect(TRACKS.map((t) => t.slug)).toEqual([
      'foundations',
      'principles',
      'interaction',
      'platforms',
      'history',
      'ai-era',
    ]);
  });

  it('only links to learn and glossary pages that exist', () => {
    const keys = new Set(lessons.map((l) => l.key));
    const hrefs: string[] = [];
    const visit = (nodes: unknown): void => {
      if (!Array.isArray(nodes)) return;
      for (const n of nodes as {
        type: string;
        href?: string;
        children?: unknown;
        items?: unknown[];
      }[]) {
        if (n.type === 'link' && n.href) hrefs.push(n.href);
        if (n.children) visit(n.children);
        if (n.items) n.items.forEach(visit);
      }
    };
    for (const l of lessons) visit(l.blocks);
    for (const href of hrefs) {
      const learn = /^\/learn\/([\w-]+\/[\w-]+)$/.exec(href);
      if (learn) expect(keys, href).toContain(learn[1]);
      const glossary = /^\/glossary\/([\w-]+)$/.exec(href);
      if (glossary) expect(findTerm(glossary[1] as string), href).toBeDefined();
    }
  });

  it('glossary lesson references point at existing lessons', () => {
    const keys = new Set(lessons.map((l) => l.key));
    for (const t of GLOSSARY) if (t.lesson) expect(keys, t.slug).toContain(t.lesson);
  });

  it('drills reference existing lessons', () => {
    const keys = new Set(lessons.map((l) => l.key));
    for (const d of DRILLS) expect(keys, d.id).toContain(d.principle);
  });

  it('produces Article structured data', () => {
    const l = lessons.find((x) => x.key === 'foundations/typography');
    expect(l).toBeDefined();
    const ld = lessonJsonLd(l!, 'https://1press.com/learn/foundations/typography');
    expect(ld['@type']).toBe('Article');
    expect(ld.headline).toBe(l!.title);
    expect(ld.articleSection).toBe('Foundations');
    expect(ld.timeRequired).toBe(`PT${readingMinutes(wordCount(l!))}M`);
  });
});
