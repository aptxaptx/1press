'use client';

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { gradeQuiz, isComplete, recordLesson, type QuizOption } from '@1press/tools/learn/client';
import { useProgress } from '../_lib/progress';
import { syncInBackground } from '../_lib/save';
import s from '../learn.module.css';

interface LessonState {
  lessonKey: string;
  answers: (number | null)[];
  answer: (index: number, option: number | null) => void;
  complete: () => void;
  completed: boolean;
  ready: boolean;
  score: number | null;
}

const LessonContext = createContext<LessonState | null>(null);

function useLesson(): LessonState {
  const ctx = useContext(LessonContext);
  if (!ctx) throw new Error('Lesson components must be inside <LessonProgress>');
  return ctx;
}

/**
 * Holds quiz answers for one lesson and records completion in local progress (and the account,
 * when signed in). A lesson completes when the learner presses "Mark complete" or when the
 * quiz passes (isComplete in @1press/tools/learn).
 */
export function LessonProgress({
  lessonKey,
  quizzes,
  children,
}: {
  lessonKey: string;
  quizzes: { options: QuizOption[] }[];
  children: ReactNode;
}) {
  const { progress, ready, update } = useProgress();
  const [answers, setAnswers] = useState<(number | null)[]>(() => quizzes.map(() => null));

  const record = useCallback(
    (score: number) => {
      const next = update((p) => recordLesson(p, lessonKey, score, new Date().toISOString()));
      syncInBackground(next);
    },
    [lessonKey, update],
  );

  const answer = useCallback(
    (index: number, option: number | null) => {
      const next = answers.map((a, i) => (i === index ? option : a));
      setAnswers(next);
      if (option === null) return;
      const result = gradeQuiz(quizzes, next);
      // A passing quiz completes the lesson; recordLesson keeps the best score.
      if (isComplete(result)) record(result.score);
    },
    [answers, quizzes, record],
  );

  const complete = useCallback(() => {
    const result = gradeQuiz(quizzes, answers);
    record(result.answered > 0 ? result.score : 0);
  }, [answers, quizzes, record]);

  const done = progress.completed[lessonKey];
  const value = useMemo<LessonState>(
    () => ({
      lessonKey,
      answers,
      answer,
      complete,
      completed: ready && Boolean(done),
      ready,
      score: done ? done.quizScore : null,
    }),
    [lessonKey, answers, answer, complete, ready, done],
  );
  return <LessonContext.Provider value={value}>{children}</LessonContext.Provider>;
}

/** One quiz question. Answers lock on pick; a wrong answer can be tried again. */
export function Quiz({
  index,
  total,
  question,
  options,
  why,
}: {
  index: number;
  total: number;
  question: string;
  options: QuizOption[];
  why: string;
}) {
  const { answers, answer } = useLesson();
  const id = useId();
  const picked = answers[index] ?? null;
  const correctIndex = options.findIndex((o) => o.correct);
  const answered = picked !== null;
  const right = answered && picked === correctIndex;

  return (
    <section className={s.quiz} aria-labelledby={`${id}-q`}>
      <p className={s.quizLabel}>
        {total > 1 ? `Quiz, question ${index + 1} of ${total}` : 'Quiz'}
      </p>
      <p id={`${id}-q`} className={s.quizQuestion}>
        {question}
      </p>
      <ul className={s.quizOptions} role="list">
        {options.map((o, i) => {
          const state = !answered
            ? ''
            : i === correctIndex
              ? s.optionRight
              : i === picked
                ? s.optionWrong
                : s.optionDim;
          return (
            <li key={i}>
              <button
                type="button"
                className={`${s.option} ${state}`}
                aria-pressed={picked === i}
                disabled={answered}
                onClick={() => answer(index, i)}
              >
                <span className={s.optionMark} aria-hidden="true">
                  {answered && i === correctIndex ? (
                    <Check />
                  ) : answered && i === picked ? (
                    <Cross />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </span>
                <span>{o.text}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite" className={s.quizFeedback}>
        {answered ? (
          <>
            <p className={right ? s.feedbackRight : s.feedbackWrong}>
              {right
                ? 'Correct.'
                : `Not quite. The answer is: ${options[correctIndex]?.text ?? ''}`}
            </p>
            <p>{why}</p>
            {!right ? (
              <button type="button" className={s.textButton} onClick={() => answer(index, null)}>
                Try again
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

/** "Mark complete", or the completed state once the lesson is done. */
export function CompleteBar() {
  const { completed, complete, ready, score } = useLesson();
  return (
    <div className={s.completeBar} aria-live="polite">
      {completed ? (
        <p className={s.completeDone}>
          <Check />
          <span>
            Lesson complete{score !== null && score > 0 ? `. Quiz score ${score}%.` : '.'} Your
            progress is saved on this device.
          </span>
        </p>
      ) : (
        <>
          <p className={s.completeHint}>
            Finished reading? Answer the quiz or mark the lesson complete.
          </p>
          <button type="button" className={s.primaryButton} onClick={complete} disabled={!ready}>
            Mark complete
          </button>
        </>
      )}
    </div>
  );
}

export function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M3 8.5l3 3 7-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Cross() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M4 4l8 8M12 4l-8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
