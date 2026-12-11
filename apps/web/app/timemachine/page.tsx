import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { canViewTimemachine, loadTimemachine } from '@/lib/timemachine/load';
import { Player } from './Player';
import s from './timemachine.module.css';

export const metadata: Metadata = {
  title: 'Time machine',
  description: 'Watch 1press being built, edit by edit, and compare any two steps.',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function TimemachinePage() {
  if (!(await canViewTimemachine())) notFound();
  const { frames, steps } = await loadTimemachine();
  const repo = process.env.GITHUB_REPO_URL?.replace(/\/$/, '') ?? null;
  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>Time machine</h1>
        <p className={s.lede}>
          Every 15 seconds of the build, captured from the page being worked on, with each task
          marked as a milestone. {frames.length} frames and {steps.length} milestones so far.
        </p>
      </header>
      <Player frames={frames} steps={steps} repo={repo} />
    </div>
  );
}
