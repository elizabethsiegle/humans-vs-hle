import raw from "./questions.json";
import type { Question, QuestionWithAnswer } from "./types";

const ALL_QUESTIONS = raw as QuestionWithAnswer[];
const QUIZ_SIZE = 10;
// The survival quiz runs until the player gets 5 questions wrong, so it can
// span many more than 10 questions. Serve a deep, category-diverse ordering
// up front; a player who clears the whole set simply wins by exhaustion.
export const SURVIVAL_SIZE = 30;
const CHOICE_LETTERS = "ABCDEFGHIJ".split("");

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
  pool: QuestionWithAnswer[] = ALL_QUESTIONS,
  size: number = QUIZ_SIZE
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
    if (picked.length >= size) break;
    picked.push(q);
  }

  return shuffle(picked.slice(0, size), rng).map((q) => relabelChoices(q, rng));
}

// Shuffle a question's choices for display variety, then re-letter them
// sequentially (A, B, C, ...) so the visible labels stay in order, and remap
// `answer` to the new letter of the originally-correct choice.
function relabelChoices(
  q: QuestionWithAnswer,
  rng: () => number
): QuestionWithAnswer {
  const shuffled = shuffle(q.choices, rng);
  const correctIndex = shuffled.findIndex((c) => c.letter === q.answer);
  const choices = shuffled.map((c, i) => ({ letter: CHOICE_LETTERS[i]!, text: c.text }));
  return { ...q, choices, answer: CHOICE_LETTERS[correctIndex]! };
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
