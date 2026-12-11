import type { Metadata } from 'next';
import Link from 'next/link';
import { Container } from '@/components/page/Container';
import { TOOLS } from './_lib/registry';
import s from './index.module.css';

export const metadata: Metadata = {
  title: 'Free design tools',
  description:
    'Free tools for builders: color palettes, contrast, type scales, spacing, icons, logos, screenshot to tokens and a taste checker. Every tool exports tokens and a prompt.',
  alternates: { canonical: '/tools' },
};

export default function ToolsIndex() {
  return (
    <Container>
      <header className={s.head}>
        <h1 className={s.title}>Free tools</h1>
        <p className={s.lede}>
          Small tools that each make one part of a design system. Every tool exports tokens and a prompt your AI can follow, and
          the system exporter combines them into one system.
        </p>
      </header>
      <ul className={s.grid}>
        {TOOLS.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className={s.card}>
              <span className={s.name}>{t.name}</span>
              <span className={s.summary}>{t.summary}</span>
              <span className={s.runs}>Runs in: {t.runs.toLowerCase()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}
