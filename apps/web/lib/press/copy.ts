/** Plain copy for each press state (CLAUDE.md section 4 voice: short, plain, no hype). */
import type { PressStatus } from '@1press/taste/press/index';

export const STEPS: { status: PressStatus; label: string; detail: string }[] = [
  { status: 'queued', label: 'In line', detail: 'Your press starts in a moment.' },
  {
    status: 'capturing',
    label: 'Capturing',
    detail: 'Taking the page at desktop and phone sizes.',
  },
  { status: 'scoring', label: 'Scoring', detail: 'Checking it against the taste standard.' },
  { status: 'reprinting', label: 'Reprinting', detail: 'Setting it again in your chosen taste.' },
];

export const DONE_COPY = 'Done. Opening your result.';
export const FAILED_COPY = 'This press did not finish.';

export function stepIndex(status: PressStatus): number {
  if (status === 'done') return STEPS.length;
  if (status === 'failed') return -1;
  return STEPS.findIndex((s) => s.status === status);
}

export const LIMIT_COPY = {
  signup: "You've used today's 3 free presses. Sign up free to get 10 a day.",
  tomorrow: "You've used today's 10 presses. Come back tomorrow for more.",
} as const;
