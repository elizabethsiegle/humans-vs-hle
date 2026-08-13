import { MODELS } from "./models";
import type { Choice, ModelConfig, Question } from "./types";

export interface GradedQuestion {
  id: string;
  category: string;
  question: string;
  choices: Choice[];
  yourAnswer: string | null;
  correctAnswer: string;
  correct: boolean;
  author?: string;
}

export interface GradeResult {
  score: number;
  total: number;
  questions: GradedQuestion[];
}

export function gradeQuiz(
  questions: Question[],
  correctAnswers: Record<string, string>,
  userAnswers: Record<string, string>
): GradeResult {
  const graded: GradedQuestion[] = questions.map((q) => {
    const yourAnswer = userAnswers[q.id] ?? null;
    const correctAnswer = correctAnswers[q.id];
    return {
      id: q.id,
      category: q.category,
      question: q.question,
      choices: q.choices,
      yourAnswer,
      correctAnswer,
      correct: yourAnswer === correctAnswer,
      author: q.author,
    };
  });
  const score = graded.filter((g) => g.correct).length;
  return { score, total: questions.length, questions: graded };
}

export interface ModelComparison {
  modelsAverageCorrect: number;
  humanCorrect: number;
  outperformPercent: number;
}

// Deterministic by design: a given score always yields the same comparison.
// Each model's expected correct count on `total` questions is its published
// HLE accuracy × total (the mean of independent Bernoulli trials), so we use
// that expectation directly instead of re-rolling coin flips per submit. That
// keeps a shared result link showing the same numbers every time it loads.
export function computeModelComparison(
  total: number,
  humanCorrect: number,
  models: ModelConfig[] = MODELS
): ModelComparison {
  const perModelCorrect = models.map((model) => model.accuracy * total);
  const modelsAverageCorrect =
    perModelCorrect.reduce((sum, n) => sum + n, 0) / models.length;
  const outperformPercent = total === 0 ? 0 : ((modelsAverageCorrect - humanCorrect) / total) * 100;
  return { modelsAverageCorrect, humanCorrect, outperformPercent };
}

// Back-compat alias: callers and tests still import `simulateModelComparison`,
// but there's nothing simulated about it anymore.
export const simulateModelComparison = computeModelComparison;
