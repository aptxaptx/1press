import { describe, expect, it } from 'vitest';
import {
  LEARN_SLUGS,
  RULES,
  findHype,
  fixPrompt,
  parseCode,
  runCodeRules,
  scoreCode,
  scoreMarks,
} from '../src/check';
import type { Mark } from '@1press/taste';
import { AI_LANDING, LOW_CONTRAST_CSS, PLAIN_HTML, RESTRAINED_CSS } from './check-fixtures';

const rulesOf = (marks: Mark[]): string[] => marks.map((m) => m.rule);

describe('AI default landing page', () => {
  const r = scoreCode(AI_LANDING, 'Landing.tsx');
  it('scores under 50', () => {
    expect(r.score).toBeLessThan(50);
  });
  it('flags the expected rules', () => {
    expect(rulesOf(r.marks)).toEqual(
      expect.arrayContaining([
        'ai-default-look',
        'emoji-icons',
        'hype-copy',
        'type-scale',
        'effects',
      ]),
    );
  });
  it('sorts marks by severity', () => {
    const order = { high: 0, medium: 1, low: 2 };
    const sev = r.marks.map((m) => order[m.severity]);
    expect(sev).toEqual([...sev].sort((a, b) => a - b));
  });
  it('gives specific details with evidence', () => {
    const hype = r.marks.find((m) => m.rule === 'hype-copy');
    expect(hype?.detail).toContain('"supercharge"');
    const ts = r.marks.find((m) => m.rule === 'type-scale');
    expect(ts?.detail).toMatch(/\d+ distinct font sizes/);
  });
});

describe('restrained CSS', () => {
  const r = scoreCode(RESTRAINED_CSS, 'styles.css');
  it('scores 85 or more with no high marks', () => {
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.marks.filter((m) => m.severity === 'high')).toEqual([]);
  });
});

describe('plain HTML with accessibility gaps', () => {
  const r = scoreCode(PLAIN_HTML);
  it('flags alt-text and focus', () => {
    expect(rulesOf(r.marks)).toEqual(expect.arrayContaining(['alt-text', 'focus']));
    expect(r.marks.find((m) => m.rule === 'alt-text')?.detail).toContain('1 of 2');
  });
});

describe('contrast', () => {
  it('flags #999 on #fff', () => {
    const r = scoreCode(LOW_CONTRAST_CSS);
    const m = r.marks.find((x) => x.rule === 'contrast');
    expect(m).toBeDefined();
    expect(m?.severity).toBe('high');
    expect(m?.detail).toContain('#999999 on #ffffff');
  });
  it('passes #333 on #fff', () => {
    const r = scoreCode('.note { color: #333; background: #fff; }');
    expect(rulesOf(r.marks)).not.toContain('contrast');
  });
  it('uses the large-text threshold', () => {
    const r = scoreCode('.big { color: #888; background: #fff; font-size: 32px; }');
    expect(rulesOf(r.marks)).not.toContain('contrast');
  });
});

describe('robustness', () => {
  it('empty and garbage input do not throw and score high', () => {
    for (const input of ['', '\u0000ÿ�', '<<<{{{', null, undefined]) {
      expect(() => scoreCode(input)).not.toThrow();
      const r = scoreCode(input);
      expect(r.score).toBeGreaterThanOrEqual(5);
      expect(r.score).toBeLessThanOrEqual(100);
    }
    expect(scoreCode('').score).toBe(100);
  });
});

describe('individual rules', () => {
  it('spacing off the 4px grid', () => {
    const r = scoreCode('.a { padding: 13px 15px; margin: 22px; gap: 16px; }');
    expect(rulesOf(r.marks)).toContain('spacing-grid');
  });
  it('typefaces over two', () => {
    const r = scoreCode(
      '.a{font-family:Inter} .b{font-family:"Playfair Display"} .c{font-family:Lato} .d{font-family:"JetBrains Mono"}',
    );
    const m = r.marks.find((x) => x.rule === 'typefaces');
    expect(m?.title).toBe('3 typefaces');
  });
  it('several accent hues, ignoring status colors', () => {
    const r = scoreCode(
      ':root{--danger:#dc2626;--success:#16a34a} .a{color:#2563eb} .b{color:#db2777} .c{color:#ea580c}',
    );
    const m = r.marks.find((x) => x.rule === 'color-count');
    expect(m?.title).toBe('3 accent hues');
  });
  it('one accent hue is fine', () => {
    const r = scoreCode('.a{color:#5b45e0} .b{background:#4a36c4} .c{color:#1c1b3a}');
    expect(rulesOf(r.marks)).not.toContain('color-count');
  });
  it('small targets in CSS', () => {
    const r = scoreCode('button.icon { height: 28px; }');
    expect(rulesOf(r.marks)).toContain('touch-targets');
  });
  it('outline none with focus-visible replacement passes', () => {
    const r = scoreCode(
      'button:focus { outline: none; } button:focus-visible { box-shadow: 0 0 0 2px #5b45e0; }',
    );
    expect(rulesOf(r.marks)).not.toContain('focus');
  });
  it('Tailwind outline-none with focus ring passes', () => {
    const r = scoreCode(
      '<button className="outline-none focus-visible:ring-2 hover:bg-gray-100 h-11">Save</button>',
      'a.tsx',
    );
    expect(rulesOf(r.marks)).not.toContain('focus');
  });
  it('hype words', () => {
    expect(findHype('A revolutionary, seamless way to unlock growth')).toEqual([
      'revolutionary',
      'seamless',
      'unlock',
    ]);
    expect(findHype('Send invoices and get paid in two days')).toEqual([]);
  });
  it('radius sprawl', () => {
    const r = scoreCode(
      '.a{border-radius:3px}.b{border-radius:7px}.c{border-radius:11px}.d{border-radius:18px}',
    );
    expect(rulesOf(r.marks)).toContain('radius');
  });
  it('missing states for a form', () => {
    const r = scoreCode('<form><input name="email"><button>Send</button></form>');
    const m = r.marks.find((x) => x.rule === 'missing-states');
    expect(m?.evidence).toEqual(expect.arrayContaining(['hover', 'error']));
  });
});

describe('metadata and scoring', () => {
  it('every rule points at a known learn slug', () => {
    for (const r of RULES) expect(LEARN_SLUGS).toContain(r.learn);
    const marks = runCodeRules(parseCode(AI_LANDING, 'x.tsx'));
    for (const m of marks) expect(LEARN_SLUGS as readonly string[]).toContain(m.learn);
  });
  it('caps deductions per rule and floors at 5', () => {
    const many: Mark[] = Array.from({ length: 30 }, (_, i) => ({
      rule: RULES[i % RULES.length]?.id ?? 'contrast',
      severity: 'high' as const,
      title: 't',
      detail: 'd',
      fix: 'f',
      learn: 'foundations/color',
    }));
    const r = scoreMarks(many);
    expect(r.score).toBe(5);
    const one = scoreMarks(many.filter((m) => m.rule === 'contrast'));
    expect(one.score).toBe(80);
    expect(one.rules['contrast']).toBe(0);
    expect(one.rules['focus']).toBe(1);
  });
});

describe('fixPrompt', () => {
  const r = scoreCode(AI_LANDING, 'Landing.tsx');
  it('lists fixes in priority order, then the system, then the baseline', () => {
    const p = fixPrompt(r, { taste: { name: 'Linear', tokens: 'canvas #f7f8f8, accent #5e6ad2' } });
    expect(p).toContain('Fix these, in this order:');
    expect(p).toContain('Follow this design system:');
    expect(p).toContain('Linear taste: canvas #f7f8f8');
    expect(p.indexOf('Fix these')).toBeLessThan(p.indexOf('Follow this design system'));
    expect(p.indexOf('Follow this design system')).toBeLessThan(
      p.indexOf('taste-standard baseline'),
    );
    expect(p).toContain('4.5:1 text contrast');
    expect(p).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it('works without a taste', () => {
    const p = fixPrompt(scoreCode(''));
    expect(p).not.toContain('Follow this design system');
    expect(p).toContain('No problems were found');
  });
});
