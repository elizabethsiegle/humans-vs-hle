import raw from "./questions.json";
import type { Question, QuestionWithAnswer } from "./types";

const ALL_QUESTIONS = raw as QuestionWithAnswer[];
const QUIZ_SIZE = 10;

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickQuizQuestions(
  rng: () => number = Math.random,
  pool: QuestionWithAnswer[] = ALL_QUESTIONS
): QuestionWithAnswer[] {
  const byCategory = new Map<string, QuestionWithAnswer[]>();
  for (const q of pool) {
    const list = byCategory.get(q.category) ?? [];
    list.push(q);
    byCategory.set(q.category, list);
  }

  const picked: QuestionWithAnswer[] = [];
  const usedIds = new Set<string>();

  for (const questions of byCategory.values()) {
    const [choice] = shuffle(questions, rng);
    if (choice) {
      picked.push(choice);
      usedIds.add(choice.id);
    }
  }

  const remaining = shuffle(
    pool.filter((q) => !usedIds.has(q.id)),
    rng
  );
  for (const q of remaining) {
    if (picked.length >= QUIZ_SIZE) break;
    picked.push(q);
  }

  return shuffle(picked.slice(0, QUIZ_SIZE), rng).map((q) => ({
    ...q,
    choices: shuffle(q.choices, rng),
  }));
}

export function stripAnswers(questions: QuestionWithAnswer[]): Question[] {
  return questions.map(({ answer: _answer, ...rest }) => rest);
}

export function getQuestionsById(ids: string[]): Question[] {
  const byId = new Map(ALL_QUESTIONS.map((q) => [q.id, q]));
  return ids.map((id) => {
    const found = byId.get(id);
    if (!found) throw new Error(`Unknown question id: ${id}`);
    const { answer: _answer, ...rest } = found;
    return rest;
  });
}
