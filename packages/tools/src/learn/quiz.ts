/** Quiz grading for lessons (CLAUDE.md section 17). Pure and browser safe. */
import type { QuizBlock } from './markdown';

export interface QuestionResult {
  answered: boolean;
  correct: boolean;
  /** Index of the correct option, or -1 if the quiz is malformed. */
  correctIndex: number;
  /** The option the learner picked, or null. */
  answer: number | null;
}

export interface QuizResult {
  correct: number;
  total: number;
  /** 0..100, rounded. 100 when there are no questions. */
  score: number;
  answered: number;
  perQuestion: QuestionResult[];
}

/**
 * Grade answers against quizzes. `answers[i]` is the chosen option index for quiz i; a missing,
 * negative or out-of-range value counts as unanswered.
 */
export function gradeQuiz(
  quizzes: readonly Pick<QuizBlock, 'options'>[],
  answers: ReadonlyArray<number | null | undefined>,
): QuizResult {
  const perQuestion = quizzes.map((q, i): QuestionResult => {
    const a = answers[i];
    const answered = typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < q.options.length;
    const correctIndex = q.options.findIndex((o) => o.correct);
    return {
      answered,
      correct: answered && q.options[a as number]?.correct === true,
      correctIndex,
      answer: answered ? (a as number) : null,
    };
  });
  const total = quizzes.length;
  const correct = perQuestion.filter((p) => p.correct).length;
  const answered = perQuestion.filter((p) => p.answered).length;
  return {
    correct,
    total,
    answered,
    score: total === 0 ? 100 : Math.round((correct / total) * 100),
    perQuestion,
  };
}

export const PASS_SCORE = 50;

/** A lesson is complete when the quiz score is at least 50, or every question has been answered. */
export function isComplete(result: QuizResult): boolean {
  return result.score >= PASS_SCORE || result.answered === result.total;
}
