import type { Metadata } from 'next';
import Link from 'next/link';
import { ToolPage } from '../tools/_components/ToolPage';
import { findTool } from '../tools/_lib/registry';
import { Checker } from './Checker';
import { tasteChoices } from './_lib/tastes';
import s from './check.module.css';

const tool = findTool('taste-checker')!;

export const metadata: Metadata = {
  title: 'Taste checker: score your UI code',
  description:
    'Paste CSS, HTML or JSX, upload a file or enter a URL. Get a taste score, marks linked to lessons, an honest roast and a fix prompt for your AI.',
  alternates: { canonical: '/check' },
};

export default function Page() {
  const tastes = tasteChoices();
  return (
    <ToolPage tool={tool}>
      <Checker tastes={tastes} />
      <section className={s.about} aria-labelledby="about-title">
        <h2 id="about-title" className={s.sectionTitle}>
          What it checks
        </h2>
        <p className={s.help}>
          The rules of the <Link href="/standard">taste standard</Link>: type scale, typefaces and
          weights, accent colors, the AI-default look, emoji icons, radius, shadows, the spacing
          grid, eyebrow labels, hype copy, effects, text contrast, touch targets, focus and missing
          states. Every mark links to a lesson that explains why.
        </p>
      </section>
    </ToolPage>
  );
}
