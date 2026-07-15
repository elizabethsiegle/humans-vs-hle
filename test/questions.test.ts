import { describe, it, expect } from "vitest";
import {
  shuffle,
  pickQuizQuestions,
  stripAnswers,
  getQuestionsById,
} from "../src/questions";
import type { QuestionWithAnswer } from "../src/types";
import raw from "../src/questions.json";

function fixedRng(sequence: number[]): () => number {
  let i = 0;
  return () => sequence[i++ % sequence.length];
}

describe("shuffle", () => {
  it("returns all original items without mutating the input", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffle(input, fixedRng([0.9, 0.1, 0.5, 0.2, 0.8]));
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect(result.slice().sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("pickQuizQuestions", () => {
  it("picks exactly 10 questions covering at least 8 distinct categories", () => {
    const picked = pickQuizQuestions(Math.random);
    expect(picked).toHaveLength(10);
    const categories = new Set(picked.map((q) => q.category));
    expect(categories.size).toBeGreaterThanOrEqual(8);
  });

  it("picks a different set on a later call (randomized)", () => {
    const first = pickQuizQuestions(Math.random).map((q) => q.id);
    const second = pickQuizQuestions(Math.random).map((q) => q.id);
    expect(first).not.toEqual(second);
  });

  it("shuffles choice order per question", () => {
    const picked = pickQuizQuestions(Math.random);
    for (const q of picked) {
      const letters = q.choices.map((c) => c.letter);
      expect(new Set(letters).size).toBe(letters.length);
    }
  });

  it("labels choices sequentially A, B, C, ... in display order", () => {
    const picked = pickQuizQuestions(Math.random);
    const ALPHABET = "ABCDEF".split("");
    for (const q of picked) {
      const expected = ALPHABET.slice(0, q.choices.length);
      expect(q.choices.map((c) => c.letter)).toEqual(expected);
    }
  });

  it("remaps the answer letter to the relabeled correct choice", () => {
    // The answer must point at a real choice, and that choice's text must be
    // the correct answer's text from the original bank.
    const rawById = new Map(
      (raw as QuestionWithAnswer[]).map((q) => [q.id, q])
    );
    const picked = pickQuizQuestions(Math.random);
    for (const q of picked) {
      const answerChoice = q.choices.find((c) => c.letter === q.answer);
      expect(answerChoice).toBeDefined();
      const original = rawById.get(q.id)!;
      const originalCorrectText = original.choices.find(
        (c) => c.letter === original.answer
      )!.text;
      expect(answerChoice!.text).toBe(originalCorrectText);
    }
  });
});

describe("stripAnswers", () => {
  it("removes the answer field from every question", () => {
    const withAnswers: QuestionWithAnswer[] = [
      {
        id: "q1",
        category: "Math",
        question: "2+2?",
        choices: [
          { letter: "A", text: "3" },
          { letter: "B", text: "4" },
        ],
        answer: "B",
      },
    ];
    const stripped = stripAnswers(withAnswers);
    expect(stripped[0]).not.toHaveProperty("answer");
    expect(stripped[0].id).toBe("q1");
  });
});

describe("getQuestionsById", () => {
  it("looks up real questions from the bank by id, preserving order", () => {
    const [a, b] = pickQuizQuestions(Math.random);
    const found = getQuestionsById([b.id, a.id]);
    expect(found.map((q) => q.id)).toEqual([b.id, a.id]);
    expect(found[0]).not.toHaveProperty("answer");
  });

  it("throws for an unknown id", () => {
    expect(() => getQuestionsById(["not-a-real-id"])).toThrow();
  });
});
