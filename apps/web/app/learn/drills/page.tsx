import type { Metadata } from 'next';
import { Container } from '@/components/page/Container';
import { Crumbs } from '../_components/Crumbs';
import { allLessons } from '../_lib/data';
import s from '../learn.module.css';
import { DailyDrill } from './DailyDrill';

export const metadata: Metadata = {
  title: 'Daily taste drill',
  description:
    'A one-minute design drill: two versions of the same screen, pick the better one and see why. Keep a daily streak.',
  alternates: { canonical: '/learn/drills' },
};

export default function DrillsPage() {
  const lessonTitles = Object.fromEntries(allLessons().map((l) => [l.key, l.title]));
  return (
    <Container>
      <header className={s.head}>
        <Crumbs
          items={[
            { name: 'Learn', href: '/learn' },
            { name: 'Daily drill', href: '/learn/drills' },
          ]}
        />
        <h1 className={s.title}>Daily drill</h1>
        <p className={s.lede}>
          Two versions of the same piece of UI. Pick the better one, then see why. It takes a
          minute.
        </p>
      </header>
      <DailyDrill lessonTitles={lessonTitles} />
    </Container>
  );
}
