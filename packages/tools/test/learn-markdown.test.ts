import { describe, expect, it } from 'vitest';
import {
  parseInline,
  parseMarkdown,
  renderInlineHtml,
  renderInlineText,
  renderLessonHtml,
  frontmatterList,
} from '../src/learn/markdown';
import {
  parseLesson,
  lintLesson,
  wordCount,
  readingMinutes,
  findHypeWords,
  hasEmoji,
  LessonParseError,
} from '../src/learn/lessons';
import { gradeQuiz, isComplete } from '../src/learn/quiz';

const SAMPLE = `---
title: Sample
summary: A short sample.
track: foundations
position: 1
principle: sample
screens: linear-settings, stripe-pricing
glossary: hierarchy, contrast
---
## First heading

A paragraph with **bold**, *italic*, \`code\` and a [link](/learn/foundations/grids).
It continues on a second line.

### Second heading

- one
- two **strong**

1. first
2. second

> A quote
> over two lines.

\`\`\`do
caption: Good
text: Do this
  and keep going.
\`\`\`

\`\`\`dont
caption: Bad
text: Not this.
\`\`\`

\`\`\`quiz
q: Which one?
- [ ] Wrong
- [x] Right
- [ ] Also wrong
why: Because.
\`\`\`
`;

describe('parseMarkdown', () => {
  const doc = parseMarkdown(SAMPLE);

  it('reads frontmatter', () => {
    expect(doc.errors).toEqual([]);
    expect(doc.frontmatter.title).toBe('Sample');
    expect(frontmatterList(doc.frontmatter.screens)).toEqual(['linear-settings', 'stripe-pricing']);
    expect(frontmatterList('')).toEqual([]);
  });

  it('parses every block type', () => {
    expect(doc.blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'heading',
      'list',
      'list',
      'quote',
      'do',
      'dont',
      'quiz',
    ]);
    const [h2, p, h3, ul, ol, quote, d, dont, quiz] = doc.blocks;
    expect(h2).toMatchObject({ type: 'heading', level: 2 });
    expect(h3).toMatchObject({ type: 'heading', level: 3 });
    expect(p?.type === 'paragraph' && renderInlineText(p.children)).toBe(
      'A paragraph with bold, italic, code and a link. It continues on a second line.',
    );
    expect(ul).toMatchObject({ type: 'list', ordered: false });
    expect(ol).toMatchObject({ type: 'list', ordered: true });
    expect(ul?.type === 'list' && ul.items.length).toBe(2);
    expect(quote?.type === 'quote' && renderInlineText(quote.children)).toBe(
      'A quote over two lines.',
    );
    expect(d).toEqual({ type: 'do', caption: 'Good', text: 'Do this and keep going.' });
    expect(dont).toEqual({ type: 'dont', caption: 'Bad', text: 'Not this.' });
    expect(quiz).toEqual({
      type: 'quiz',
      question: 'Which one?',
      options: [
        { text: 'Wrong', correct: false },
        { text: 'Right', correct: true },
        { text: 'Also wrong', correct: false },
      ],
      why: 'Because.',
    });
  });

  it('parses every inline type', () => {
    expect(parseInline('a **b *c* d** `e` [f **g**](/h) *i*')).toEqual([
      { type: 'text', value: 'a ' },
      {
        type: 'strong',
        children: [
          { type: 'text', value: 'b ' },
          { type: 'em', children: [{ type: 'text', value: 'c' }] },
          { type: 'text', value: ' d' },
        ],
      },
      { type: 'text', value: ' ' },
      { type: 'code', value: 'e' },
      { type: 'text', value: ' ' },
      {
        type: 'link',
        href: '/h',
        children: [
          { type: 'text', value: 'f ' },
          { type: 'strong', children: [{ type: 'text', value: 'g' }] },
        ],
      },
      { type: 'text', value: ' ' },
      { type: 'em', children: [{ type: 'text', value: 'i' }] },
    ]);
  });

  it('keeps unmatched markers and escapes as text', () => {
    expect(renderInlineText(parseInline('2 * 3 = 6, a ** b, \\*not em\\*, [no link'))).toBe(
      '2 * 3 = 6, a ** b, *not em*, [no link',
    );
  });

  it('escapes HTML everywhere and never passes it through', () => {
    const doc = parseMarkdown(`---
title: x
---
<script>alert(1)</script> & **<b>bold</b>** [x](javascript:alert(1)) [ok](/learn/a/b "q")

\`\`\`do
caption: <img src=x onerror=alert(1)>
text: "quotes" & 'apostrophes'
\`\`\`
`);
    const html = renderLessonHtml(doc.blocks);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp;');
    expect(html).toContain('<strong>&lt;b&gt;bold&lt;/b&gt;</strong>');
    expect(html).toContain('&quot;quotes&quot; &amp; &#39;apostrophes&#39;');
    expect(renderInlineHtml(parseInline('[a](/learn/x/y)'))).toBe('<a href="/learn/x/y">a</a>');
    expect(renderInlineHtml(parseInline('[a](//evil.com)'))).toBe('a');
  });

  it('reports errors with line numbers', () => {
    const doc = parseMarkdown(
      '---\ntitle: x\n---\n# H1\n\n```html\n<p>x</p>\n```\n\n```quiz\nq: only one option\n- [x] a\n```\n',
    );
    expect(doc.errors.some((e) => e.includes('line 4') && e.includes('##'))).toBe(true);
    expect(doc.errors.some((e) => e.includes('unknown fenced block "html"'))).toBe(true);
    expect(doc.errors.some((e) => e.includes('at least two options'))).toBe(true);
    expect(parseMarkdown('---\ntitle: x\n').errors).toContain('frontmatter is not closed with ---');
    expect(parseMarkdown('```do\ntext: x\n').errors.some((e) => e.includes('not closed'))).toBe(
      true,
    );
  });

  it('handles CRLF line endings', () => {
    const doc = parseMarkdown(SAMPLE.replace(/\n/g, '\r\n'));
    expect(doc.errors).toEqual([]);
    expect(doc.blocks).toHaveLength(9);
  });
});

describe('parseLesson and lint', () => {
  it('builds a lesson from frontmatter and path', () => {
    const lesson = parseLesson(SAMPLE, '/content/lessons/foundations/sample.md');
    expect(lesson.key).toBe('foundations/sample');
    expect(lesson.glossary).toEqual(['hierarchy', 'contrast']);
    expect(lesson.quizzes).toHaveLength(1);
    expect(lesson.errors).toEqual([]);
  });

  it('throws on missing title or unknown track', () => {
    expect(() => parseLesson('---\ntrack: foundations\n---\n', 'a.md')).toThrow(LessonParseError);
    expect(() => parseLesson('---\ntitle: x\ntrack: cooking\n---\n', 'a.md')).toThrow(
      /unknown track/,
    );
  });

  it('flags a track folder mismatch', () => {
    const lesson = parseLesson(SAMPLE, 'content/lessons/history/sample.md');
    expect(lesson.errors.some((e) => e.includes('history'))).toBe(true);
  });

  it('flags short lessons, bad quizzes, missing examples, long summaries, emoji, hype and unknown glossary', () => {
    const src = `---
title: Bad lesson
summary: ${'x'.repeat(161)}
track: foundations
position: 1
principle: bad
glossary: hierarchy, not-a-term
---
This is a seamless way to elevate your design. Nice \u{1F680}.

\`\`\`do
text: ok
\`\`\`

\`\`\`quiz
q: Two right?
- [x] a
- [x] b
\`\`\`
`;
    const rules = lintLesson(parseLesson(src, 'foundations/bad.md')).map((p) => p.rule);
    expect(rules).toEqual(
      expect.arrayContaining([
        'reading-time',
        'quiz',
        'examples',
        'summary',
        'emoji',
        'hype',
        'glossary',
      ]),
    );
  });

  it('counts words including do, dont and quiz text', () => {
    const lesson = parseLesson(SAMPLE, 'foundations/sample.md');
    // headings 4, paragraph 15, lists 5, quote 5, do 6, dont 3, quiz 7
    expect(wordCount(lesson)).toBe(45);
  });

  it('rounds reading time up at 200 words per minute', () => {
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(1)).toBe(1);
    expect(readingMinutes(200)).toBe(1);
    expect(readingMinutes(201)).toBe(2);
    expect(readingMinutes(1000)).toBe(5);
    expect(readingMinutes(1001)).toBe(6);
  });

  it('finds hype word inflections but not unrelated words', () => {
    expect(findHypeWords('It unlocks and empowers; seamlessly elevated.').sort()).toEqual([
      'elevated',
      'empowers',
      'seamlessly',
      'unlocks',
    ]);
    expect(findHypeWords('Use elevation and shadows. A cutting edge case.')).toEqual([
      'cutting edge',
    ]);
    expect(findHypeWords('Elevation, powerful, lock screen.')).toEqual([]);
    expect(hasEmoji('plain text, 4.5:1 contrast')).toBe(false);
    expect(hasEmoji('done ✅')).toBe(true);
  });
});

describe('quiz grading', () => {
  const q = (correct: number, n = 3) => ({
    options: Array.from({ length: n }, (_, i) => ({ text: String(i), correct: i === correct })),
  });

  it('grades answers and reports per question', () => {
    const r = gradeQuiz([q(1), q(0), q(2)], [1, 2, 2]);
    expect(r).toMatchObject({ correct: 2, total: 3, answered: 3, score: 67 });
    expect(r.perQuestion.map((p) => p.correct)).toEqual([true, false, true]);
    expect(r.perQuestion[1]).toEqual({
      answered: true,
      correct: false,
      correctIndex: 0,
      answer: 2,
    });
  });

  it('treats missing and out-of-range answers as unanswered', () => {
    const r = gradeQuiz([q(1), q(0)], [5]);
    expect(r.answered).toBe(0);
    expect(r.score).toBe(0);
    expect(r.perQuestion[0]?.answer).toBeNull();
    expect(gradeQuiz([q(0)], [-1]).answered).toBe(0);
    expect(gradeQuiz([q(0)], [null]).answered).toBe(0);
  });

  it('completes at 50 percent or when all are answered', () => {
    expect(isComplete(gradeQuiz([q(0), q(0)], [0]))).toBe(true); // 50%
    expect(isComplete(gradeQuiz([q(0), q(0), q(0)], [0]))).toBe(false); // 33%, not all answered
    expect(isComplete(gradeQuiz([q(0), q(0)], [1, 1]))).toBe(true); // 0%, all answered
    expect(isComplete(gradeQuiz([], []))).toBe(true);
    expect(gradeQuiz([], []).score).toBe(100);
  });
});
