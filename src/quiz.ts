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

export function simulateModelComparison(
  total: number,
  humanCorrect: number,
  models: ModelConfig[] = MODELS,
  rng: () => number = Math.random
): ModelComparison {
  const perModelCorrect = models.map((model) => {
    let correct = 0;
    for (let i = 0; i < total; i++) {
      if (rng() < model.accuracy) correct++;
    }
    return correct;
  });
  const modelsAverageCorrect =
    perModelCorrect.reduce((sum, n) => sum + n, 0) / models.length;
  const outperformPercent = total === 0 ? 0 : ((modelsAverageCorrect - humanCorrect) / total) * 100;
  return { modelsAverageCorrect, humanCorrect, outperformPercent };
}
