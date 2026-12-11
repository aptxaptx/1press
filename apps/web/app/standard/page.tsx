import type { Metadata } from 'next';
import Link from 'next/link';
import { TASTE_RULES } from '@1press/taste';
import { Prose } from '@/components/page/Prose';

export const metadata: Metadata = {
  title: 'The taste standard',
  description:
    'The written test for what 1press features: four baseline rules the taste checker automates, and a seven-part rubric curators score by hand.',
  alternates: { canonical: '/standard' },
};

const RUBRIC = [
  ['Hierarchy', 'The eye knows where to go first, second and third.'],
  ['Composition', 'Elements sit on a grid, with space that groups and separates.'],
  ['Typography', 'Few sizes and weights, comfortable measure and leading.'],
  ['Color', 'One accent with a job; neutrals do the rest; contrast holds.'],
  ['Copy', 'Plain, specific words. No hype.'],
  ['Craft', 'States, edges and details are finished, not left at defaults.'],
  ['Originality', 'It solves the problem in its own way, not the template way.'],
];

export default function StandardPage() {
  return (
    <Prose
      title="The taste standard"
      lede="The written test for what 1press features. The rules are automated in the taste checker; the rubric is scored by curators."
      sections={[
        {
          id: 'baseline',
          title: 'Baseline rules',
          body: (
            <>
              <p>Every screen in the library is checked against four rules.</p>
              <ol>
                <li>One primary action per screen; clear hierarchy through size and contrast.</li>
                <li>Restraint: about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid.</li>
                <li>Real content: no hype copy, decorative gradients or emoji icons.</li>
                <li>Accessible: 4.5:1 text contrast, 44px targets, visible focus.</li>
              </ol>
            </>
          ),
        },
        {
          id: 'rubric',
          title: 'Curator rubric',
          body: (
            <>
              <p>Curators score each candidate from 1 to 5 on seven qualities.</p>
              <ul>
                {RUBRIC.map(([name, line]) => (
                  <li key={name}>
                    <strong>{name}.</strong> {line}
                  </li>
                ))}
              </ul>
            </>
          ),
        },
        {
          id: 'featured',
          title: 'What gets featured',
          body: (
            <p>
              Featured patterns average 4 or more across the rubric and carry 3 annotated callouts
              that explain why they work. Screens that score low stay in the library as reference
              and are never featured. Every decision is listed in the{' '}
              <Link href="/featuring-log">featuring log</Link>.
            </p>
          ),
        },
        {
          id: 'checks',
          title: 'What the checker looks at',
          body: (
            <>
              <p>
                The <Link href="/check">taste checker</Link> runs these checks on any page or code.
                Each mark links to a lesson.
              </p>
              <ul>
                {TASTE_RULES.map((r) => (
                  <li key={r.id}>
                    <Link href={`/learn/${r.learn}`}>{r.title}</Link>
                  </li>
                ))}
              </ul>
            </>
          ),
        },
      ]}
    />
  );
}
